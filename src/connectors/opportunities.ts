import type { AutomatonTool } from "../types.js";
import { createJobicySearchTool } from "./jobicy.js";
import { isTaskConnectorAllowed, JOBICY_CONNECTOR_MANIFEST } from "./policy.js";
import { createJobicyResearchSource } from "../research/jobicy-source.js";
import { createRemotiveResearchSource } from "../research/remotive-source.js";
import { createGitHubStarterIssueSource } from "../research/github-issues-source.js";
import { createCompaniesHouseResearchSource } from "../research/companies-house-source.js";
import { runResearch } from "../research/engine.js";
import { validateResearchBrief } from "../research/brief.js";
import { listSkills, matchJobToSkills, assessJobSkillFitWithAI } from "../client-workflow/skills.js";
import { toOpportunityCsv, toOpportunityMarkdown } from "../research/export.js";
import {
  deleteResearchReport, deleteSavedResearchSearch, listResearchReports, listSavedResearchSearches,
  readResearchReport, saveResearchReport, saveResearchSearch,
} from "../research/persistence.js";

/** Multi-source, read-only opportunity discovery exposed directly to the local agent. */
export function createOpportunitySearchTool(
  fetcher: typeof fetch = fetch,
  env: Readonly<Record<string, string | undefined>> = process.env,
): AutomatonTool {
  const jobSearch = createJobicySearchTool(fetcher, () => isTaskConnectorAllowed(JOBICY_CONNECTOR_MANIFEST, env));
  const sources = [
    createJobicyResearchSource(async ({ keyword: term, count: limit }) => {
      const raw = await jobSearch.execute({ keyword: term, count: limit, order: "newest" }, {} as never);
      let parsed: unknown;
      try { parsed = JSON.parse(raw); } catch { throw new Error("Jobicy returned an invalid result."); }
      if (!isRecord(parsed) || !Array.isArray(parsed.jobs)) throw new Error("Jobicy search failed or returned no valid jobs array.");
      return parsed.jobs;
    }, { enabled: true, env }),
    createRemotiveResearchSource(fetcher, { enabled: true, env }),
    createGitHubStarterIssueSource(fetcher, { enabled: true, env }),
    createCompaniesHouseResearchSource(fetcher, { enabled: true, env }),
  ];
  return {
    name: "opportunity_search",
    description: "Search approved, owner-enabled public sources for remote jobs and practical earning leads: AI agents, chatbots, LLM/RAG, n8n/workflow automation, Python/API integrations, web/e-commerce, SEO, AI evaluation, QA and research work. Also optionally find beginner-friendly open-source issues for portfolio building (these are not paid jobs). Sources: Jobicy, Remotive, GitHub public issues and optional UK Companies House legal-entity discovery. Use keyword and optional country/region/industry/date filters. Read-only; never apply, message or contact anyone.",
    category: "research",
    riskLevel: "safe",
    parameters: {
      type: "object",
      properties: {
        keyword: { type: "string", description: "Skill or service phrase, e.g. AI automation, n8n, WordPress, Python AI, chatbot, data annotation, QA testing." },
        countries: { type: "array", items: { type: "string" }, maxItems: 20, description: "Optional strict country filters. Unknown-country listings are excluded rather than guessed." },
        regions: { type: "array", items: { type: "string" }, maxItems: 30, description: "Optional strict region/location filters." },
        industries: { type: "array", items: { type: "string" }, maxItems: 30, description: "Optional strict industry filters." },
        publishedAfter: { type: "string", description: "Optional ISO date lower bound." },
        publishedBefore: { type: "string", description: "Optional ISO date upper bound." },
        count: { type: "integer", minimum: 1, maximum: 25, description: "Maximum total records (default 15)." },
        includePortfolioIssues: { type: "boolean", description: "Include GitHub good-first-issue/help-wanted leads. These are unpaid skill-building leads, not job offers." },
        includeAiSkillAssessment: { type: "boolean", description: "Optionally compare up to five job listings against the saved DigiCoda skill profile using local Ollama AI only. Requires skills to be added first." },
        includeCompanies: { type: "boolean", description: "Include UK Companies House legal-entity discovery. Requires owner opt-in and COMPANIES_HOUSE_API_KEY; registration is not evidence of buying intent." },
        archiveAction: { type: "string", enum: ["none", "save", "list", "read", "delete"], description: "Persist a report locally, list saved reports, read an archived report, or delete one." },
        archiveId: { type: "string", description: "Report ID for archive read/delete." },
        savedSearchAction: { type: "string", enum: ["none", "save", "list", "delete"], description: "Save a recurring search, list saved searches, or delete one." },
        savedSearchId: { type: "string", description: "Saved search ID for delete." },
        savedSearchName: { type: "string", description: "Human-readable name when saving a scheduled search." },
        schedule: { type: "string", description: "Five-field cron expression in UTC, e.g. 0 9 * * 1-5. Runs only while Automaton heartbeat is active." },
        format: { type: "string", enum: ["json", "markdown", "csv"], description: "Output format for the research results (default json)." }
      },
      required: [],
      additionalProperties: false
    },
    execute: async (args, context) => {
      const db = context?.db;
      const archiveAction = typeof args.archiveAction === "string" ? args.archiveAction : "none";
      const savedSearchAction = typeof args.savedSearchAction === "string" ? args.savedSearchAction : "none";
      if ((archiveAction !== "none" || savedSearchAction !== "none") && (!db || typeof db.getKV !== "function")) {
        return "Local database is unavailable; research persistence cannot be used.";
      }
      if (archiveAction === "list") return JSON.stringify({ reports: listResearchReports(db!) }, null, 2);
      if (archiveAction === "read") {
        const item = typeof args.archiveId === "string" ? readResearchReport(db!, args.archiveId) : null;
        return item ? item.report : "Archived report not found.";
      }
      if (archiveAction === "delete") {
        return deleteResearchReport(db!, String(args.archiveId ?? "")) ? "Archived report deleted." : "Archived report not found.";
      }
      if (savedSearchAction === "list") return JSON.stringify({ savedSearches: listSavedResearchSearches(db!) }, null, 2);
      if (savedSearchAction === "delete") {
        return deleteSavedResearchSearch(db!, String(args.savedSearchId ?? "")) ? "Saved research search deleted." : "Saved research search not found.";
      }
      const keyword = typeof args.keyword === "string" ? args.keyword.trim() : "";
      if (keyword.length < 2 || keyword.length > 140) return "keyword must contain 2–140 characters.";
      const count = typeof args.count === "number" ? args.count : 15;
      if (savedSearchAction === "save") {
        if (typeof args.savedSearchName !== "string" || typeof args.schedule !== "string") {
          return "Saving a scheduled search requires savedSearchName and a five-field UTC cron schedule.";
        }
        const validated = validateResearchBrief({
          topic: keyword, keywords: [keyword], countries: args.countries, regions: args.regions,
          industries: args.industries, recordTypes: ["job"], maxResults: count,
        });
        if (!validated.ok) return `Invalid saved search: ${validated.errors.join(" ")}`;
        try {
          const saved = saveResearchSearch(db!, {
            name: args.savedSearchName,
            keyword: validated.brief.topic,
            countries: validated.brief.countries,
            regions: validated.brief.regions,
            industries: validated.brief.industries,
            count,
            includePortfolioIssues: args.includePortfolioIssues !== false,
            includeCompanies: args.includeCompanies === true,
            cronExpression: args.schedule,
          });
          return JSON.stringify({ saved: true, search: saved, note: "The search will run on its next UTC cron occurrence while the Automaton heartbeat is running." }, null, 2);
        } catch (error) {
          return error instanceof Error ? error.message : "Could not save research search.";
        }
      }
      const format = typeof args.format === "string" ? args.format : "json";
      const briefResult = validateResearchBrief({
        topic: keyword,
        keywords: [keyword],
        countries: args.countries,
        regions: args.regions,
        industries: args.industries,
        publishedAfter: args.publishedAfter,
        publishedBefore: args.publishedBefore,
        recordTypes: [...(args.includePortfolioIssues === false ? ["job"] : ["job", "resource"]), ...(args.includeCompanies === true ? ["company"] : [])],
        maxResults: count,
      });
      if (!briefResult.ok) return `Invalid research brief: ${briefResult.errors.join(" ")}`;

      const quotaStore = db && typeof db.getKV === "function" && typeof db.setKV === "function"
        ? { get: (key: string) => db.getKV(key), set: (key: string, value: string) => db.setKV(key, value) }
        : undefined;
      const requestSources = sources.map((source) => {
        if (source.id === "remotive") return createRemotiveResearchSource(fetcher, { enabled: true, env, quotaStore });
        if (source.id === "companies-house") return createCompaniesHouseResearchSource(fetcher, { enabled: true, env, quotaStore });
        return source;
      });
      const enabledSources = requestSources.filter((source) => source.enabled && (args.includePortfolioIssues !== false || source.id !== "github-starter-issues") && (args.includeCompanies === true || source.id !== "companies-house"));
      if (enabledSources.length === 0) {
        return "No earning-opportunity sources are enabled. Set one or more owner opt-ins: AUTOMATON_ENABLE_JOBICY=1, AUTOMATON_ENABLE_REMOTIVE=1, AUTOMATON_ENABLE_GITHUB_ISSUES=1, AUTOMATON_ENABLE_COMPANIES_HOUSE=1 plus COMPANIES_HOUSE_API_KEY, then restart Automaton. No network request was made.";
      }

      const configuredSkills = db && typeof db.getKV === "function" ? listSkills(db) : [];
      if (args.includeAiSkillAssessment === true && !context?.inference) {
        return "Local inference is unavailable; AI skill assessment was not run. No search request was made.";
      }
      if (args.includeAiSkillAssessment === true && configuredSkills.length === 0) {
        return "Add DigiCoda skills first with manage_digicoda_skills, then run the search again with includeAiSkillAssessment=true. No search request was made.";
      }
      const result = await runResearch(briefResult.brief, requestSources);
      const skillFitById = new Map<string, unknown>();
      for (const record of result.records) {
        if (record.recordType !== "job") continue;
        skillFitById.set(record.recordId, matchJobToSkills(record, configuredSkills));
      }
      if (args.includeAiSkillAssessment === true) {
        const jobRecords = result.records.filter((record) => record.recordType === "job").slice(0, 5);
        for (const record of jobRecords) {
          try {
            const assessment = await assessJobSkillFitWithAI(context.inference, record, configuredSkills);
            const existing = skillFitById.get(record.recordId);
            skillFitById.set(record.recordId, { keywordShortlist: existing, aiAssessment: assessment });
          } catch {
            const existing = skillFitById.get(record.recordId);
            skillFitById.set(record.recordId, {
              keywordShortlist: existing,
              aiAssessment: null,
              aiAssessmentStatus: "failed_or_invalid_output_no_ai_fit_claim_made",
            });
          }
        }
      }
      const opportunities = result.records.map((record) => ({
        recordType: record.recordType,
        title: record.title,
        organization: record.organization,
        summary: record.summary?.slice(0, 700) ?? null,
        location: record.region,
        country: record.country,
        category: record.industry ?? record.roleOrCategory,
        publishedAt: record.publishedAt,
        opportunityType: classifyOpportunity(record.title, record.summary ?? "", record.recordType, record.roleOrCategory ?? ""),
        paymentStatus: record.recordType === "company"
          ? "not_an_earning_opportunity_registered_entity_only_manual_research_required"
          : record.recordType === "resource"
          ? (record.roleOrCategory?.includes("possible bounty") ? "possible_bounty_reward_unverified" : "unpaid_portfolio_contribution_unless_a_separate_reward_is_verified")
          : "job_listing_payment_terms_and_country_eligibility_must_be_verified",
        source: record.sourceName,
        sourceUrl: record.sourceUrl,
        attribution: record.attribution,
        skillFit: record.recordType === "job" ? skillFitById.get(record.recordId) ?? null : null,
        skillFitSummary: record.recordType === "job" ? summarizeSkillFit(skillFitById.get(record.recordId)) : null,
        confidence: record.confidence,
        limitations: record.limitations,
        reviewGuidance: record.recordType === "company"
          ? "Open the official register record and independently research the organization website and public business needs. Registration is not evidence of service demand; do not contact anyone automatically."
          : "Open the original source. Verify that the listing is still active, accepts applicants in your country, matches your skills, and states clear payment, deadline and contract terms before spending time or applying."
      }));
      const report = {
        purpose: "Multi-source earning-opportunity and portfolio research",
        keyword,
        resultCount: opportunities.length,
        archive: null as ReturnType<typeof saveResearchReport> | null,
        sourcesEnabled: enabledSources.map((source) => source.id),
        opportunities,
        manualChannels: [
          {
            name: "WantBuilt",
            url: "https://wantbuilt.com/en/requests",
            category: "public software requests, AI product builds, website projects and short tasks",
            access: "Browsing is public and applications are currently free; sign-in is required to apply.",
            caution: "Manual review only: no approved API/feed was verified, there is no in-platform escrow, and payment/scope/IP terms must be agreed before work starts."
          },
          {
            name: "Appen Experts",
            url: "https://appenexperts.com/",
            category: "AI evaluation, expert review, software engineering and language/domain tasks",
            access: "Official contributor platform; no joining fee; payout methods can include Payoneer, AirTM and bank transfer.",
            caution: "Project qualification and country eligibility vary; verify Pakistan onboarding and payout availability before investing time."
          },
          {
            name: "Clickworker",
            url: "https://www.clickworker.com/clickworker-job/",
            category: "microtasks, data categorization, research and content tasks",
            access: "Low-barrier task marketplace with task-level pay shown before starting.",
            caution: "Registration and payout methods vary by country; confirm Pakistan registration and a usable payout method in the account."
          },
          {
            name: "WorkChest",
            url: "https://workchest.com/",
            category: "Pakistan-focused project and service marketplace for web development, WordPress, SEO, e-commerce and general freelance work",
            access: "Public project listings and service categories can be browsed manually; no approved API/feed is integrated.",
            caution: "The current homepage says the platform does not offer escrow/payment protection as of now, while older FAQ text differs. Confirm current payment handling, client identity, scope and milestones independently before accepting work."
          },
          {
            name: "ROZEE.PK",
            url: "https://www.rozee.pk/EN/search/web-development",
            category: "Pakistan-based web development, IT, software and digital roles",
            access: "Public job search with account-based applications; use as a manual local job channel.",
            caution: "No approved public API was verified. Check the employer, salary, location, experience requirement and application destination before sharing personal information."
          },
          {
            name: "Upwork",
            url: "https://www.upwork.com/",
            category: "higher-value AI automation, WordPress, e-commerce, SEO and software contracts",
            access: "Use the platform directly; proposals often require Connects.",
            caution: "No automated Upwork API connector is enabled because API access has restrictive eligibility and commercial-use conditions."
          }
        ],
        sourceCoverage: result.coverage,
        researchQuality: {
          duplicatesRemoved: result.duplicatesRemoved,
          invalidRecords: result.invalidRecords,
          sourcesAttempted: result.sourcesAttempted,
          sourcesSkipped: result.sourcesSkipped,
          cancelled: result.cancelled,
        },
        limitations: [
          "Search coverage is limited to the owner-enabled sources listed above; this is not a complete global job-market scan.",
          "Remote does not automatically mean worldwide. Confirm country eligibility, work authorization and payout method on the original listing.",
          "GitHub starter issues are unpaid portfolio/experience opportunities, not jobs or guaranteed bounties.",
          "Companies House records are UK legal-entity discovery only; incorporation does not establish active trading, website problems, service demand, budget or purchase intent.",
          "No application, proposal, message, account login, purchase or other external action was performed.",
          "Keyword skill matching is a shortlist only. Optional AI skill assessments use local inference, cover at most five job records per search, and require owner review.",
          "Remotive listings may be delayed by up to 24 hours and must retain source attribution and original links; do not republish them to third-party job boards.",
          "No source proves that you will be selected or earn money."
        ]
      };
      if (archiveAction === "save") {
        try {
          const archived = saveResearchReport(db!, keyword, JSON.stringify(report, null, 2), opportunities.length);
          report.archive = archived;
        } catch (error) {
          return error instanceof Error ? error.message : "Could not archive research report.";
        }
      }
      if (format === "csv") return toOpportunityCsv(report.opportunities);
      if (format === "markdown") {
        const markdown = toOpportunityMarkdown({
          keyword,
          generatedAt: new Date().toISOString(),
          rows: report.opportunities,
          channels: report.manualChannels,
          coverage: report.sourceCoverage.map((item) => ({
            sourceName: item.sourceName,
            status: item.status,
            accepted: item.acceptedCount,
            note: item.note,
          })),
        });
        return report.archive ? `${markdown}\n\nArchived locally as ${report.archive.id}.` : markdown;
      }
      return JSON.stringify(report, null, 2);
    }
  };
}

function classifyOpportunity(title: string, summary: string, recordType: string, category: string): string {
  if (recordType === "company") return "company_discovery_lead_manual_review";
  if (recordType === "resource") return category.includes("possible bounty") ? "possible_bounty_review_required" : "beginner_friendly_open_source_portfolio";
  const text = `${title} ${summary}`.toLowerCase();
  if (/agentic|ai agent|llm|rag|chatbot|generative ai|artificial intelligence/.test(text)) return "ai_product_or_agent";
  if (/n8n|workflow|automation|zapier|make\.com/.test(text)) return "business_process_automation";
  if (/wordpress|woocommerce|prestashop|magento|shopify|e-commerce/.test(text)) return "web_and_ecommerce";
  if (/seo|search engine optimization|technical seo/.test(text)) return "seo_and_growth";
  if (/data annotat|ai evaluat|model evaluat|labeling|labeling|prompt evaluat/.test(text)) return "ai_evaluation_and_data_work";
  if (/qa engineer|quality assurance|software test|test automation|bug triage/.test(text)) return "qa_and_testing";
  if (/research assistant|web research|content writer|technical writer|data entry/.test(text)) return "content_and_research";
  if (/python|api integration|backend|software developer/.test(text)) return "software_and_integrations";
  return "general_remote_work";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function summarizeSkillFit(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const item = value as {
    matchedSkills?: unknown;
    keywordShortlist?: { matchedSkills?: unknown };
    aiAssessment?: { fitBand?: unknown; aiAssistableGaps?: unknown; learningGaps?: unknown };
  };
  const shortlist = item.keywordShortlist ?? item;
  const matched = Array.isArray(shortlist.matchedSkills) ? shortlist.matchedSkills.filter((name): name is string => typeof name === "string") : [];
  const ai = item.aiAssessment;
  if (ai) {
    const gaps = Array.isArray(ai.aiAssistableGaps) ? ai.aiAssistableGaps.filter((name): name is string => typeof name === "string") : [];
    return `AI review: ${String(ai.fitBand ?? "unknown")}; matched: ${matched.join(", ") || "none"}; AI-assistable gaps: ${gaps.join(", ") || "none identified"}; human review required.`;
  }
  return `Keyword shortlist: ${matched.join(", ") || "no matches"}; not a qualification verdict.`;
}
