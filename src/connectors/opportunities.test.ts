import { describe, expect, it, vi } from "vitest";
import { createOpportunitySearchTool } from "./opportunities.js";

const jobicyPayload = { success: true, jobs: [{
  id: 7, jobTitle: "AI Agent Developer", companyName: "Example",
  jobGeo: "Worldwide", jobLevel: "Mid", jobType: ["Contract"],
  jobIndustry: ["Technology"], pubDate: "2026-12-18T10:00:00Z",
  jobExcerpt: "Build an AI agent", jobDescription: "<p>LLM workflow</p>",
  url: "https://jobicy.com/jobs/ai-agent"
}] };

describe("multi-source earning opportunity search", () => {
  it("does not make network requests until at least one source is explicitly enabled", async () => {
    const fetcher = vi.fn();
    const tool = createOpportunitySearchTool(fetcher as unknown as typeof fetch, {});
    const result = await tool.execute({ keyword: "AI automation" }, {} as never);
    expect(result).toContain("No earning-opportunity sources are enabled");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("searches Jobicy and labels AI/software work without promising income", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify(jobicyPayload), { status: 200, headers: { "content-type": "application/json" } }));
    const tool = createOpportunitySearchTool(fetcher as unknown as typeof fetch, { AUTOMATON_ENABLE_JOBICY: "1" });
    const result = JSON.parse(await tool.execute({ keyword: "AI agent", count: 5 }, {} as never));
    expect(result.resultCount).toBe(1);
    expect(result.opportunities[0].opportunityType).toBe("ai_product_or_agent");
    expect(result.opportunities[0].paymentStatus).toContain("payment terms");
    expect(result.opportunities[0].source).toBe("Jobicy");
    expect(result.limitations.join(" ")).toContain("No source proves");
    expect(result.manualChannels.map((item: { name: string }) => item.name)).toEqual(["WantBuilt", "Appen Experts", "Clickworker", "Upwork"]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("aggregates approved Jobicy, Remotive and GitHub starter issue sources", async () => {
    const remotiveJob = {
      id: 12, title: "AI Automation Engineer", company_name: "Remotive Co",
      url: "https://remotive.com/remote-jobs/software-dev/ai-automation-engineer-12",
      candidate_required_location: "Worldwide", publication_date: "2026-12-17T10:00:00Z",
      description: "<p>Build n8n and LLM workflows</p>", salary: "$1,000–$2,000",
      job_type: "Contract", category: "Software Development"
    };
    const githubIssue = {
      id: 99, title: "Add beginner-friendly API example",
      html_url: "https://github.com/example/project/issues/4",
      repository_url: "https://api.github.com/repos/example/project",
      created_at: "2026-12-17T10:00:00Z", updated_at: "2026-12-18T10:00:00Z",
      body: "Add a small example.", labels: [{ name: "good first issue" }]
    };
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("https://jobicy.com/")) return new Response(JSON.stringify(jobicyPayload), { status: 200 });
      if (url.startsWith("https://remotive.com/")) return new Response(JSON.stringify({ jobs: [remotiveJob] }), { status: 200 });
      if (url.startsWith("https://api.github.com/")) return new Response(JSON.stringify({ items: [githubIssue] }), { status: 200 });
      return new Response("unexpected host", { status: 500 });
    });
    const env = {
      AUTOMATON_ENABLE_JOBICY: "1",
      AUTOMATON_ENABLE_REMOTIVE: "1",
      AUTOMATON_ENABLE_GITHUB_ISSUES: "1"
    };
    const tool = createOpportunitySearchTool(fetcher as unknown as typeof fetch, env);
    const result = JSON.parse(await tool.execute({ keyword: "AI automation", count: 10 }, {} as never));
    expect(result.resultCount).toBe(3);
    expect(result.sourcesEnabled).toEqual(["jobicy", "remotive", "github-starter-issues"]);
    expect(result.opportunities.map((item: { source: string }) => item.source)).toEqual([
      "Jobicy", "Remotive", "GitHub Open Source Issues"
    ]);
    expect(result.opportunities[2].paymentStatus).toContain("unpaid_portfolio");
    expect(result.opportunities[2].opportunityType).toBe("beginner_friendly_open_source_portfolio");
    expect(result.sourceCoverage).toHaveLength(3);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("enforces strict country filters instead of guessing unknown remote eligibility", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify(jobicyPayload), { status: 200 }));
    const tool = createOpportunitySearchTool(fetcher as unknown as typeof fetch, { AUTOMATON_ENABLE_JOBICY: "1" });
    const result = JSON.parse(await tool.execute({ keyword: "AI agent", countries: ["Pakistan"] }, {} as never));
    expect(result.resultCount).toBe(0);
    expect(result.sourceCoverage[0].countryCoverage).toBe("unknown");
  });

  it("rejects invalid keywords before network access", async () => {
    const fetcher = vi.fn();
    const tool = createOpportunitySearchTool(fetcher as unknown as typeof fetch, { AUTOMATON_ENABLE_JOBICY: "1" });
    expect(await tool.execute({ keyword: "x" }, {} as never)).toContain("2–140");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("returns Markdown and CSV exports on explicit request", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify(jobicyPayload), { status: 200 }));
    const tool = createOpportunitySearchTool(fetcher as unknown as typeof fetch, { AUTOMATON_ENABLE_JOBICY: "1" });
    const csv = await tool.execute({ keyword: "AI agent", format: "csv" }, {} as never);
    expect(csv).toContain("record_type");
    expect(csv).toContain("https://jobicy.com/jobs/ai-agent");
    const markdown = await tool.execute({ keyword: "AI agent", format: "markdown" }, {} as never);
    expect(markdown).toContain("# Opportunity Research Report");
    expect(markdown).toContain("Manual earning channels");
  });

});
