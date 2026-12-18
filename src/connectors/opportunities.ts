import type { AutomatonTool } from "../types.js";
import { createJobicySearchTool } from "./jobicy.js";
import { isTaskConnectorAllowed, JOBICY_CONNECTOR_MANIFEST } from "./policy.js";

/**
 * Owner-facing opportunity finder. It deliberately uses only the already
 * approved, opt-in Jobicy connector; other marketplaces are not scraped.
 */
export function createOpportunitySearchTool(
  fetcher: typeof fetch = fetch,
  env: Readonly<Record<string, string | undefined>> = process.env,
): AutomatonTool {
  const jobSearch = createJobicySearchTool(fetcher, () => isTaskConnectorAllowed(JOBICY_CONNECTOR_MANIFEST, env));
  return {
    name: "opportunity_search",
    description: "Find public remote earning opportunities relevant to AI-assisted software work: AI app/chatbot development, AI agents, workflow automation, n8n, Python, web development, WordPress, e-commerce and technical SEO. This first release searches Jobicy only. Use keyword, optional geo/industry, and count. Results are leads to review, not guaranteed paid work. Never apply or contact anyone automatically.",
    category: "research",
    riskLevel: "safe",
    parameters: {
      type: "object",
      properties: {
        keyword: { type: "string", description: "Specific skill/service search, e.g. AI automation, n8n, WordPress, Python AI, chatbot." },
        geo: { type: "string", description: "Optional Jobicy location slug such as worldwide, europe, usa, apac. Omit for source default." },
        industry: { type: "string", description: "Optional Jobicy industry slug." },
        count: { type: "integer", minimum: 1, maximum: 25, description: "Maximum number of listings (default 10)." }
      },
      required: ["keyword"],
      additionalProperties: false
    },
    execute: async (args, context) => {
      const keyword = typeof args.keyword === "string" ? args.keyword.trim() : "";
      if (keyword.length < 2 || keyword.length > 140) return "keyword must contain 2–140 characters.";
      const searchArgs: Record<string, unknown> = { keyword, count: args.count ?? 10, order: "newest" };
      if (typeof args.geo === "string") searchArgs.geo = args.geo;
      if (typeof args.industry === "string") searchArgs.industry = args.industry;
      const result = await jobSearch.execute(searchArgs, context);
      let parsed: unknown;
      try { parsed = JSON.parse(result); } catch { return result; }
      if (!isRecord(parsed) || !Array.isArray(parsed.jobs)) return result;
      const jobs = parsed.jobs.filter(isRecord).map((job) => ({
        ...job,
        opportunityType: classifyOpportunity(job),
        reviewGuidance: "Check eligibility, required skills, client legitimacy, deadline and payment terms on the original listing before deciding whether to apply."
      }));
      return JSON.stringify({
        ...parsed,
        purpose: "Earning-opportunity discovery",
        keyword,
        resultCount: jobs.length,
        jobs,
        limitations: [
          "This connector searches Jobicy only; it is not a complete view of global or Pakistan-local vacancies.",
          "A listing is not proof of selection, payment, client legitimacy or guaranteed income.",
          "No application, message, account login, proposal or external action was performed."
        ]
      }, null, 2);
    }
  };
}

function classifyOpportunity(job: Record<string, unknown>): string {
  const text = [job.title, job.description, job.excerpt, job.industry].flatMap((value) =>
    Array.isArray(value) ? value : [value]
  ).filter((value): value is string => typeof value === "string").join(" ").toLowerCase();
  if (/agentic|ai agent|llm|rag|chatbot|generative ai|artificial intelligence/.test(text)) return "ai_product_or_agent";
  if (/n8n|workflow|automation|zapier|make\.com/.test(text)) return "business_process_automation";
  if (/wordpress|woocommerce|prestashop|magento|shopify|e-commerce/.test(text)) return "web_and_ecommerce";
  if (/seo|search engine optimization|technical seo/.test(text)) return "seo_and_growth";
  if (/python|api integration|backend|software developer/.test(text)) return "software_and_integrations";
  return "general_remote_work";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
