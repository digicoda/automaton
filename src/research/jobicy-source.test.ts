import { describe, expect, it, vi } from "vitest";
import { createJobicyResearchSource } from "./jobicy-source.js";
import { validateResearchBrief } from "./brief.js";
import { runResearch } from "./engine.js";

const listing = {
  id: 77,
  title: "WordPress Engineer",
  company: "Example Co",
  location: "Remote - Worldwide",
  level: "Senior",
  industry: ["Software Engineering"],
  publishedAt: "2026-12-17T09:00:00Z",
  salary: null,
  excerpt: "Build sites.",
  description: "Build WordPress sites.",
  url: "https://jobicy.com/jobs/77",
  source: "Jobicy",
};

describe("Jobicy research source", () => {
  it("is disabled by default and does not fetch until explicitly enabled", async () => {
    const search = vi.fn(async () => [listing]);
    const source = createJobicyResearchSource(search);
    const briefResult = validateResearchBrief({ topic: "WordPress" });
    if (!briefResult.ok) throw new Error("Invalid fixture brief");
    const result = await runResearch(briefResult.brief, [source], { retrievedAt: "2026-12-18T12:00:00Z" });
    expect(search).not.toHaveBeenCalled();
    expect(result.coverage[0]?.status).toBe("disabled");
  });

  it("cannot enable Jobicy without the configured owner opt-in environment flag", async () => {
    const search = vi.fn(async () => [listing]);
    const source = createJobicyResearchSource(search, { enabled: true, env: {} });
    expect(source.enabled).toBe(false);
  });

  it("uses the validated brief keyword, preserves attribution, and remains explicit about unknown geography", async () => {
    const search = vi.fn(async () => [listing]);
    const source = createJobicyResearchSource(search, { enabled: true, env: { AUTOMATON_ENABLE_JOBICY: "1" } });
    const briefResult = validateResearchBrief({ topic: "WordPress roles", keywords: ["wordpress"] });
    if (!briefResult.ok) throw new Error("Invalid fixture brief");
    const result = await runResearch(briefResult.brief, [source], { retrievedAt: "2026-12-18T12:00:00Z" });
    expect(search).toHaveBeenCalledWith(expect.objectContaining({ keyword: "wordpress", count: 25 }));
    expect(result.records[0]?.sourceId).toBe("jobicy");
    expect(result.records[0]?.country).toBeNull();
    expect(result.coverage[0]?.countryCoverage).toBe("not_requested");
    expect(result.coverage[0]?.note).toContain("not guaranteed");
  });

  it("does not return worldwide Jobicy results when a strict country filter is requested", async () => {
    const search = vi.fn(async () => [listing]);
    const source = createJobicyResearchSource(search, { enabled: true, env: { AUTOMATON_ENABLE_JOBICY: "1" } });
    const briefResult = validateResearchBrief({ topic: "WordPress", countries: ["Pakistan"] });
    if (!briefResult.ok) throw new Error("Invalid fixture brief");
    const result = await runResearch(briefResult.brief, [source], { retrievedAt: "2026-12-18T12:00:00Z" });
    expect(result.records).toHaveLength(0);
    expect(result.invalidRecords).toBe(1);
    expect(result.coverage[0]?.countryCoverage).toBe("unknown");
  });
});
