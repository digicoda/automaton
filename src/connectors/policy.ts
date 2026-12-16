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
  enabledByDefault: false;
  optInEnv: string;
  readOnly: boolean;
  noPaidFallback: boolean;
  attributionRequired: boolean;
  commercialUseAllowed: boolean;
}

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
  return env[manifest.optInEnv] === "1";
}
