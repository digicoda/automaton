import { describe, expect, it, vi } from "vitest";
import { createOpportunitySearchTool } from "./opportunities.js";
import { createSkill, saveSkill } from "../client-workflow/skills.js";

function memoryDb() {
  const values = new Map<string, string>();
  return { getKV: (key: string) => values.get(key), setKV: (key: string, value: string) => { values.set(key, value); }, deleteKV: (key: string) => { values.delete(key); } };
}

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
    expect(result.opportunities[0].paymentStatus).toContain("payment_terms");
    expect(result.opportunities[0].source).toBe("Jobicy");
    expect(result.limitations.join(" ")).toContain("No source proves");
    expect(result.manualChannels.map((item: { name: string }) => item.name)).toEqual(["WantBuilt", "Appen Experts", "Clickworker", "WorkChest", "ROZEE.PK", "Upwork"]);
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
      if (url.startsWith("https://jobicy.com/")) return new Response(JSON.stringify(jobicyPayload), { status: 200, headers: { "content-type": "application/json" } });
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
    console.log("Phase 4 multi-source result sources:", result.opportunities.map((item: { source: string; title: string }) => ({ source: item.source, title: item.title })));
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

  it("discovers UK legal entities only when explicitly requested and credentialed", async () => {
    const company = { title: "Example Software Ltd", company_number: "12345678", company_status: "active", company_type: "ltd", date_of_creation: "2024-03-02", address: { locality: "London" } };
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ items: [company] }), { status: 200 }));
    const tool = createOpportunitySearchTool(fetcher as unknown as typeof fetch, { AUTOMATON_ENABLE_COMPANIES_HOUSE: "1", COMPANIES_HOUSE_API_KEY: "test-api-key" });
    const result = JSON.parse(await tool.execute({ keyword: "software", includeCompanies: true }, {} as never));
    expect(result.resultCount).toBe(1);
    expect(result.opportunities[0].recordType).toBe("company");
    expect(result.opportunities[0].opportunityType).toBe("company_discovery_lead_manual_review");
    expect(result.opportunities[0].paymentStatus).toContain("not_an_earning_opportunity");
    expect(result.opportunities[0].sourceUrl).toContain("find-and-update.company-information.service.gov.uk");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("adds keyword skill fit and optional local AI gap analysis to job results", async () => {
    const db = memoryDb();
    saveSkill(db, createSkill({
      name: "AI Automation", category: "automation", description: "Build AI agent workflows.",
      level: "basic", enabled: true, tags: ["ai", "automation", "agent"],
    }));
    const fetcher = vi.fn(async () => new Response(JSON.stringify(jobicyPayload), { status: 200, headers: { "content-type": "application/json" } }));
    const inference = { chat: vi.fn(async (_messages: unknown, _options: unknown) => ({
      message: { content: JSON.stringify({
        requiredSkills: ["AI automation", "API integration"],
        matchedOwnerSkills: ["AI Automation"],
        learningGaps: ["API integration"],
        aiAssistableGaps: ["API integration"],
        humanCriticalGaps: ["Validate security and API access"],
        recommendedNextSteps: ["Learn API authentication foundations"],
        fitBand: "partial", confidence: "medium",
        limitations: ["Owner must verify the listing and skill requirements"],
        requiresHumanReview: true,
      }) },
    })) };
    const tool = createOpportunitySearchTool(fetcher as unknown as typeof fetch, { AUTOMATON_ENABLE_JOBICY: "1" });
    const result = JSON.parse(await tool.execute({
      keyword: "AI agent", count: 5, includeAiSkillAssessment: true,
    }, { db, inference } as never));
    expect(result.opportunities[0].skillFit.aiAssessment.fitBand).toBe("partial");
    expect(result.opportunities[0].skillFitSummary).toContain("AI review");
    expect(result.opportunities[0].skillFitSummary).toContain("AI Automation");
    expect(result.opportunities[0].skillFit.aiAssessment.aiAssistableGaps).toContain("API integration");
    expect(inference.chat).toHaveBeenCalledTimes(1);
    expect(inference.chat.mock.calls[0][1]).toMatchObject({ workload: "coding" });
  });

  it("does not consume job source quotas when AI assessment has no saved skill profile", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify(jobicyPayload), { status: 200, headers: { "content-type": "application/json" } }));
    const tool = createOpportunitySearchTool(fetcher as unknown as typeof fetch, { AUTOMATON_ENABLE_JOBICY: "1" });
    const result = await tool.execute({ keyword: "AI agent", includeAiSkillAssessment: true }, { db: memoryDb(), inference: { chat: vi.fn() } } as never);
    expect(result).toContain("Add DigiCoda skills first");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("does not claim AI skill fit when AI assessment is not requested", async () => {
    const db = memoryDb();
    saveSkill(db, createSkill({
      name: "AI Automation", category: "automation", description: "Build AI agent workflows.",
      level: "basic", enabled: true, tags: ["ai", "automation", "agent"],
    }));
    const fetcher = vi.fn(async () => new Response(JSON.stringify(jobicyPayload), { status: 200, headers: { "content-type": "application/json" } }));
    const tool = createOpportunitySearchTool(fetcher as unknown as typeof fetch, { AUTOMATON_ENABLE_JOBICY: "1" });
    const result = JSON.parse(await tool.execute({ keyword: "AI agent", count: 5 }, { db } as never));
    expect(result.opportunities[0].skillFit).toBeDefined();
    expect(result.opportunities[0].skillFit.aiAssessment).toBeUndefined();
  });

  it("archives reports and supports saved-search management in the local database", async () => {
    const db = memoryDb();
    const fetcher = vi.fn(async () => new Response(JSON.stringify(jobicyPayload), { status: 200, headers: { "content-type": "application/json" } }));
    const tool = createOpportunitySearchTool(fetcher as unknown as typeof fetch, { AUTOMATON_ENABLE_JOBICY: "1" });
    const saved = JSON.parse(await tool.execute({ keyword: "AI agent", format: "json", archiveAction: "save" }, { db } as never));
    expect(saved.archive.id).toMatch(/^[0-9A-Z]{26}$/);
    const list = JSON.parse(await tool.execute({ archiveAction: "list" }, { db } as never));
    expect(list.reports).toHaveLength(1);
    const archived = await tool.execute({ archiveAction: "read", archiveId: saved.archive.id }, { db } as never);
    expect(JSON.parse(archived).keyword).toBe("AI agent");
    const savedSearch = JSON.parse(await tool.execute({ keyword: "AI agent", savedSearchAction: "save", savedSearchName: "Daily AI", schedule: "0 9 * * *" }, { db } as never));
    expect(savedSearch.saved).toBe(true);
    const searches = JSON.parse(await tool.execute({ savedSearchAction: "list" }, { db } as never));
    expect(searches.savedSearches).toHaveLength(1);
  });

  it("enforces strict country filters instead of guessing unknown remote eligibility", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify(jobicyPayload), { status: 200, headers: { "content-type": "application/json" } }));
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
    const fetcher = vi.fn(async () => new Response(JSON.stringify(jobicyPayload), { status: 200, headers: { "content-type": "application/json" } }));
    const tool = createOpportunitySearchTool(fetcher as unknown as typeof fetch, { AUTOMATON_ENABLE_JOBICY: "1" });
    const csv = await tool.execute({ keyword: "AI agent", format: "csv" }, {} as never);
    expect(csv).toContain("record_type");
    expect(csv).toContain("https://jobicy.com/jobs/ai-agent");
    const markdown = await tool.execute({ keyword: "AI agent", format: "markdown" }, {} as never);
    expect(markdown).toContain("# Opportunity Research Report");
    expect(markdown).toContain("Manual earning channels");
  });

});
