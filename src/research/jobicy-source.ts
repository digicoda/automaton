import { isTaskConnectorAllowed, JOBICY_CONNECTOR_MANIFEST } from "../connectors/policy.js";
import type { ResearchSource } from "./engine.js";
import { mapJobicyJobToResearchRecord } from "./jobicy-adapter.js";

export interface JobicyResearchRequest {
  keyword: string;
  count: number;
  signal: AbortSignal;
}

/**
 * Wrap the existing Jobicy connector behind the common research-source contract.
 * Disabled by default; callers must explicitly enable it after connector policy checks.
 */
export function createJobicyResearchSource(
  searchJobs: (request: JobicyResearchRequest) => Promise<readonly unknown[]>,
  options: { enabled?: boolean; timeoutMs?: number; env?: Readonly<Record<string, string | undefined>> } = {},
): ResearchSource {
  return {
    id: "jobicy",
    name: "Jobicy",
    enabled: options.enabled === true && isTaskConnectorAllowed(JOBICY_CONNECTOR_MANIFEST, options.env),
    supportedRecordTypes: ["job"],
    supportedCountries: null,
    allowedSourceHosts: ["jobicy.com", "www.jobicy.com"],
    coverageNote: "Jobicy provides remote-job listings; geographic coverage is not guaranteed. Country and remote eligibility are never inferred from free-text location.",
    maxResults: 25,
    timeoutMs: options.timeoutMs ?? 15_000,
    search: ({ brief, limit, signal }) => searchJobs({
      keyword: brief.keywords[0] ?? brief.topic,
      count: limit,
      signal,
    }),
    normalize: (item, retrievedAt) => mapJobicyJobToResearchRecord(item, retrievedAt),
  };
}
