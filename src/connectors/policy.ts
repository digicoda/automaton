/**
 * Task connector pricing and safety policy.
 * Task/data connector costs are evaluated independently from LLM inference.
 */
export type TaskConnectorPricing = "free" | "free_tier" | "metered" | "paid";
export type TaskConnectorAuthentication = "none" | "optional" | "required";

export interface TaskConnectorQuota {
  maxRequestsPerSecond?: number;
  recommendedScheduledSyncsPerDay?: number;
  maxResultsPerRequest?: number;
  notes: string;
}

export interface TaskConnectorManifest {
  id: string;
  name: string;
  apiBaseUrl: string;
  termsUrl: string;
  quota: TaskConnectorQuota;
  dataRetention: "retain_with_attribution" | "no_storage" | "unknown";
  sensitiveDataAllowed: false;
  workload: "jobs" | "research" | "business_data" | "developer";
  pricing: TaskConnectorPricing;
  authentication: TaskConnectorAuthentication;
  apiKeyEnv?: string;\n  apiKeyEnv?: string;
  enabledByDefault: false;
  optInEnv: string;
  readOnly: boolean;
  noPaidFallback: boolean;
  attributionRequired: boolean;
  commercialUseAllowed: boolean;
}

export const REMOTIVE_CONNECTOR_MANIFEST: TaskConnectorManifest = {
  id: "remotive",
  name: "Remotive Public Remote Jobs API",
  apiBaseUrl: "https://remotive.com/api/remote-jobs",
  termsUrl: "https://remotive.com/remote-jobs/api",
  quota: {
    recommendedScheduledSyncsPerDay: 4,
    maxResultsPerRequest: 25,
    notes: "Provider advises max 4 requests/day and blocks more than 2/minute. Automaton hard-caps at 4 requests per UTC day and persists both the daily count and last-request timestamp in SQLite; uncached calls are spaced by at least 30 seconds across restarts, cached for 6 hours, capped at 1 MB and timed out at 15 seconds. Attribution and original Remotive links are mandatory; never republish to third-party job boards.",
  },
  dataRetention: "retain_with_attribution",
  sensitiveDataAllowed: false,
  workload: "jobs",
  pricing: "free",
  authentication: "none",
  enabledByDefault: false,
  optInEnv: "AUTOMATON_ENABLE_REMOTIVE",
  readOnly: true,
  noPaidFallback: true,
  attributionRequired: true,
  commercialUseAllowed: true,
};

export const GITHUB_ISSUES_CONNECTOR_MANIFEST: TaskConnectorManifest = {
  id: "github-starter-issues",
  name: "GitHub Public Starter Issues",
  apiBaseUrl: "https://api.github.com/search/issues",
  termsUrl: "https://docs.github.com/en/rest/issues/issues",
  quota: {
    recommendedScheduledSyncsPerDay: 24,
    maxResultsPerRequest: 20,
    notes: "Uses unauthenticated public search only; GitHub search endpoints have stricter rate limits. Automaton makes one request per run, caches briefly, and stops on 403/429. Issues are unpaid portfolio/contribution leads unless a reward is explicitly verified.",
  },
  dataRetention: "retain_with_attribution",
  sensitiveDataAllowed: false,
  workload: "developer",
  pricing: "free",
  authentication: "none",
  enabledByDefault: false,
  optInEnv: "AUTOMATON_ENABLE_GITHUB_ISSUES",
  readOnly: true,
  noPaidFallback: true,
  attributionRequired: true,
  commercialUseAllowed: true,
};

export const COMPANIES_HOUSE_CONNECTOR_MANIFEST: TaskConnectorManifest = {
  id: "companies-house",
  name: "UK Companies House Public Register",
  apiBaseUrl: "https://api.company-information.service.gov.uk/search/companies",
  termsUrl: "https://developer.company-information.service.gov.uk/",
  quota: {
    recommendedScheduledSyncsPerDay: 4,
    maxResultsPerRequest: 25,
    notes: "Requires a registered API key. Official rate limit is 600 requests per five minutes; Automaton uses one request per keyword per six hours, a 1 request/second local spacing guard, a 25-result cap and a 1 MB response cap. UK-only legal entity data; organization facts only.",
  },
  dataRetention: "retain_with_attribution",
  sensitiveDataAllowed: false,
  workload: "business_data",
  pricing: "free",
  authentication: "required",
  apiKeyEnv: "COMPANIES_HOUSE_API_KEY",
  enabledByDefault: false,
  optInEnv: "AUTOMATON_ENABLE_COMPANIES_HOUSE",
  readOnly: true,
  noPaidFallback: true,
  attributionRequired: true,
  commercialUseAllowed: true,
};

export const JOBICY_CONNECTOR_MANIFEST: TaskConnectorManifest = {
  id: "jobicy",
  name: "Jobicy Public Jobs API",
  apiBaseUrl: "https://jobicy.com/api/jobs",
  termsUrl: "https://jobicy.com/jobs-rss-feed",
  quota: {
    maxRequestsPerSecond: 30,
    recommendedScheduledSyncsPerDay: 24,
    maxResultsPerRequest: 100,
    notes: "Stay within 30 requests/second/IP; cache results and run scheduled syncs hourly or less often. Automaton caps page size at 25.",
  },
  dataRetention: "retain_with_attribution",
  sensitiveDataAllowed: false,
  workload: "jobs",
  pricing: "free",
  authentication: "none",
  enabledByDefault: false,
  optInEnv: "AUTOMATON_ENABLE_JOBICY",
  readOnly: true,
  noPaidFallback: true,
  attributionRequired: true,
  commercialUseAllowed: true,
};

export function isTaskConnectorAllowed(
  manifest: TaskConnectorManifest,
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  // Free-tier APIs with quotas need a provider-specific quota ledger before
  // they can be enabled. Paid/metered task services remain blocked by policy.
  if (manifest.pricing !== "free") return false;
  if (!manifest.readOnly || !manifest.noPaidFallback) return false;
  if (manifest.enabledByDefault) return false;
  if (manifest.authentication === "required" && (!manifest.apiKeyEnv || !env[manifest.apiKeyEnv]?.trim())) return false;
  return env[manifest.optInEnv] === "1";
}
