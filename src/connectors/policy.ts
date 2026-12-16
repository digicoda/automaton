/**
 * Task connector pricing and safety policy.
 * Task/data connector costs are evaluated independently from LLM inference.
 */
export type TaskConnectorPricing = "free" | "free_tier" | "metered" | "paid";
export type TaskConnectorAuthentication = "none" | "optional" | "required";

export interface TaskConnectorManifest {
  id: string;
  name: string;
  workload: "jobs" | "research" | "business_data" | "developer";
  pricing: TaskConnectorPricing;
  authentication: TaskConnectorAuthentication;
  enabledByDefault: false;
  optInEnv: string;
  readOnly: boolean;
  noPaidFallback: true;
  attributionRequired: boolean;
  commercialUseAllowed: boolean;
}

export const JOBICY_CONNECTOR_MANIFEST: TaskConnectorManifest = {
  id: "jobicy",
  name: "Jobicy Public Jobs API",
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
