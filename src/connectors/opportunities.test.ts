import { describe, expect, it, vi } from "vitest";
import { createOpportunitySearchTool } from "./opportunities.js";

describe("earning opportunity search", () => {
  it("is disabled unless Jobicy owner opt-in is enabled", async () => {
    const fetcher = vi.fn();
    const tool = createOpportunitySearchTool(fetcher as unknown as typeof fetch, {});
    const result = await tool.execute({ keyword: "AI automation" }, {} as never);
    expect(result).toContain("AUTOMATON_ENABLE_JOBICY=1");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("searches only the approved Jobicy source and classifies AI work", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      success: true,
      jobs: [{
        id: 7, jobTitle: "AI Agent Developer", companyName: "Example",
        jobGeo: "Worldwide", jobLevel: "Mid", jobType: ["Contract"],
        jobIndustry: ["Technology"], pubDate: "2026-12-18T10:00:00Z",
        jobExcerpt: "Build an AI agent", jobDescription: "<p>LLM workflow</p>",
        url: "https://jobicy.com/jobs/ai-agent"
      }]
    }), { status: 200, headers: { "content-type": "application/json" } }));
    const tool = createOpportunitySearchTool(fetcher as unknown as typeof fetch, { AUTOMATON_ENABLE_JOBICY: "1" });
    const result = JSON.parse(await tool.execute({ keyword: "AI agent", count: 5 }, {} as never));
    expect(result.source).toBe("Jobicy");
    expect(result.jobs[0].opportunityType).toBe("ai_product_or_agent");
    expect(result.jobs[0].reviewGuidance).toContain("payment terms");
    expect(result.limitations[0]).toContain("Jobicy only");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("rejects empty or oversized keywords before network access", async () => {
    const fetcher = vi.fn();
    const tool = createOpportunitySearchTool(fetcher as unknown as typeof fetch, { AUTOMATON_ENABLE_JOBICY: "1" });
    expect(await tool.execute({ keyword: "x" }, {} as never)).toContain("2–140");
    expect(fetcher).not.toHaveBeenCalled();
  });
});
