import { describe, expect, it, vi } from "vitest";
import { createRemotiveResearchSource } from "./remotive-source.js";
import { validateResearchBrief } from "./brief.js";
import { runResearch } from "./engine.js";

const job = { id: 12, title: "AI Automation Engineer", company_name: "Example", url: "https://remotive.com/remote-jobs/software-dev/ai-automation-engineer-12", candidate_required_location: "Worldwide", publication_date: "2026-12-17T10:00:00Z", description: "<p>Build n8n and LLM workflows</p>", salary: "$1,000–$2,000", job_type: "Contract", category: "Software Development" };

describe("Remotive research source", () => {
  it("is opt-in only and makes no request when disabled", async () => {
    const fetcher = vi.fn();
    const source = createRemotiveResearchSource(fetcher as unknown as typeof fetch, { enabled: true, env: {} });
    const brief = validateResearchBrief({ topic: "AI automation" });
    if (!brief.ok) throw new Error("invalid fixture");
    const result = await runResearch(brief.brief, [source]);
    expect(fetcher).not.toHaveBeenCalled();
    expect(result.coverage[0]?.status).toBe("disabled");
  });
  it("normalizes a listing and preserves Remotive attribution and location uncertainty", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ jobs: [job] }), { status: 200, headers: { "content-type": "application/json" } }));
    const source = createRemotiveResearchSource(fetcher as unknown as typeof fetch, { enabled: true, env: { AUTOMATON_ENABLE_REMOTIVE: "1" } });
    const brief = validateResearchBrief({ topic: "AI automation", keywords: ["AI automation"] });
    if (!brief.ok) throw new Error("invalid fixture");
    const result = await runResearch(brief.brief, [source], { retrievedAt: "2026-12-18T10:00:00Z" });
    expect(result.records[0]?.sourceId).toBe("remotive");
    expect(result.records[0]?.country).toBeNull();
    expect(result.records[0]?.sourceUrl).toContain("remotive.com");
    expect(result.records[0]?.limitations.join(" ")).toContain("24 hours");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("rejects non-Remotive URLs", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ jobs: [{ ...job, url: "https://evil.example/job" }] }), { status: 200 }));
    const source = createRemotiveResearchSource(fetcher as unknown as typeof fetch, { enabled: true, env: { AUTOMATON_ENABLE_REMOTIVE: "1" } });
    const brief = validateResearchBrief({ topic: "AI automation" });
    if (!brief.ok) throw new Error("invalid fixture");
    const result = await runResearch(brief.brief, [source]);
    expect(result.records).toHaveLength(0);
    expect(result.invalidRecords).toBe(1);
  });

  it("caches repeated identical searches so they do not consume more provider requests", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ jobs: [job] }), { status: 200 }));
    const source = createRemotiveResearchSource(fetcher as unknown as typeof fetch, { enabled: true, env: { AUTOMATON_ENABLE_REMOTIVE: "1" } });
    const brief = validateResearchBrief({ topic: "AI automation", keywords: ["AI automation"] });
    if (!brief.ok) throw new Error("invalid fixture");
    await runResearch(brief.brief, [source]);
    await runResearch(brief.brief, [source]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("reuses the bounded SQLite cache across source instances", async () => {
    const values = new Map<string, string>();
    const quotaStore = { get: (key: string) => values.get(key), set: (key: string, value: string) => values.set(key, value) };
    const firstFetch = vi.fn(async () => new Response(JSON.stringify({ jobs: [job] }), { status: 200 }));
    const first = createRemotiveResearchSource(firstFetch as unknown as typeof fetch, {
      enabled: true, env: { AUTOMATON_ENABLE_REMOTIVE: "1" }, quotaStore,
    });
    const brief = validateResearchBrief({ topic: "AI automation", keywords: ["AI automation"] });
    if (!brief.ok) throw new Error("invalid fixture");
    await runResearch(brief.brief, [first]);
    const secondFetch = vi.fn();
    const second = createRemotiveResearchSource(secondFetch as unknown as typeof fetch, {
      enabled: true, env: { AUTOMATON_ENABLE_REMOTIVE: "1" }, quotaStore,
    });
    await runResearch(brief.brief, [second]);
    expect(secondFetch).not.toHaveBeenCalled();
  });

  it("reserves the daily request count in the persistent quota store", async () => {
    const values = new Map<string, string>();
    const quotaStore = { get: (key: string) => values.get(key), set: (key: string, value: string) => values.set(key, value) };
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ jobs: [job] }), { status: 200 }));
    const source = createRemotiveResearchSource(fetcher as unknown as typeof fetch, {
      enabled: true, env: { AUTOMATON_ENABLE_REMOTIVE: "1" }, quotaStore
    });
    const brief = validateResearchBrief({ topic: "AI automation", keywords: ["AI automation"] });
    if (!brief.ok) throw new Error("invalid fixture");
    await runResearch(brief.brief, [source]);
    expect(values.get("research:remotive:requests:" + new Date().toISOString().slice(0, 10))).toBe("1");
    expect(Number(values.get("research:remotive:last-request-at"))).toBeGreaterThan(0);
  });

});
