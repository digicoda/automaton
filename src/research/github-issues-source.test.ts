import { describe, expect, it, vi } from "vitest";
import { createGitHubStarterIssueSource } from "./github-issues-source.js";
import { validateResearchBrief } from "./brief.js";
import { runResearch } from "./engine.js";

const issue = { id: 99, title: "Add beginner-friendly API example", html_url: "https://github.com/example/project/issues/4", repository_url: "https://api.github.com/repos/example/project", state: "open", created_at: "2026-12-17T10:00:00Z", updated_at: "2026-12-18T10:00:00Z", body: "Add a small example.", labels: [{ name: "good first issue" }] };

describe("GitHub starter issue source", () => {
  it("requires explicit opt-in", async () => {
    const fetcher = vi.fn();
    const source = createGitHubStarterIssueSource(fetcher as unknown as typeof fetch, { enabled: true, env: {} });
    const brief = validateResearchBrief({ topic: "API examples", recordTypes: ["resource"] });
    if (!brief.ok) throw new Error("invalid fixture");
    const result = await runResearch(brief.brief, [source]);
    expect(fetcher).not.toHaveBeenCalled();
    expect(result.coverage[0]?.status).toBe("disabled");
  });
  it("returns online contribution leads but never describes them as paid", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ items: [issue] }), { status: 200 }));
    const source = createGitHubStarterIssueSource(fetcher as unknown as typeof fetch, { enabled: true, env: { AUTOMATON_ENABLE_GITHUB_ISSUES: "1" } });
    const brief = validateResearchBrief({ topic: "API examples", keywords: ["API examples"], recordTypes: ["resource"] });
    if (!brief.ok) throw new Error("invalid fixture");
    const result = await runResearch(brief.brief, [source]);
    expect(result.records[0]?.recordType).toBe("resource");
    expect(result.records[0]?.sourceId).toBe("github-starter-issues");
    expect(result.records[0]?.limitations.join(" ")).toContain("not a paid job");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("rejects pull requests and non-GitHub issue links", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ items: [{ ...issue, pull_request: { url: "https://api.github.com/pulls/1" } }, { ...issue, id: 100, html_url: "https://evil.example/issue" }] }), { status: 200 }));
    const source = createGitHubStarterIssueSource(fetcher as unknown as typeof fetch, { enabled: true, env: { AUTOMATON_ENABLE_GITHUB_ISSUES: "1" } });
    const brief = validateResearchBrief({ topic: "API examples", recordTypes: ["resource"] });
    if (!brief.ok) throw new Error("invalid fixture");
    const result = await runResearch(brief.brief, [source]);
    expect(result.records).toHaveLength(0);
  });

  it("marks a reward phrase as an unverified signal rather than guaranteed pay", async () => {
    const bountyIssue = { ...issue, id: 101, title: "Fix parser", body: "A $500 bounty reward is available after sponsor acceptance." };
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ items: [bountyIssue] }), { status: 200 }));
    const source = createGitHubStarterIssueSource(fetcher as unknown as typeof fetch, { enabled: true, env: { AUTOMATON_ENABLE_GITHUB_ISSUES: "1" } });
    const brief = validateResearchBrief({ topic: "parser", recordTypes: ["resource"] });
    if (!brief.ok) throw new Error("invalid fixture");
    const result = await runResearch(brief.brief, [source]);
    expect(result.records[0]?.roleOrCategory).toContain("possible bounty");
    expect(result.records[0]?.limitations[0]).toContain("unverified");
  });

});
