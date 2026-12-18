/**
 * DigiCoda provider selection policy.
 *
 * This module selects an already-configured provider; it does not make
 * network requests, discover credentials, or enable paid spending.
 * External API integrations (search, jobs, CRM, code hosting, etc.) are
 * task connectors and should use the same explicit free/paid policy.
 */

export type Workload =
  | "general"
  | "job_search"
  | "client_hunting"
  | "research"
  | "content_writing"
  | "coding"
  | "development";

export type ProviderTier = "free_api" | "ollama" | "paid_api";

export interface ProviderCandidate {
  id: string;
  tier: ProviderTier;
  enabled: boolean;
  supports: Workload[];
  /** Remaining provider credits/quota, when known. Unknown is not treated as free. */
  remainingFreeCredits?: number;
  /** Paid providers must be separately enabled by the owner. */
  ownerEnabled?: boolean;
  /** Approval for this specific paid operation/session. */
  ownerApprovedForThisRun?: boolean;
  estimatedCostCents?: number;
  dailyBudgetRemainingCents?: number;
}

export interface ProviderSelection {
  providerId: string;
  tier: ProviderTier;
  reason: string;
}

/**
 * Priority is intentionally strict:
 * configured free API with verified positive quota -> local Ollama ->
 * paid API only with explicit owner enablement, per-run approval and budget.
 */
export function selectProvider(
  workload: Workload,
  candidates: ProviderCandidate[],
): ProviderSelection | null {
  // Capability matching is exact: a generic provider declaration must not
  // accidentally authorize sending coding/development prompts to a hosted API.
  const supports = (p: ProviderCandidate) =>
    p.enabled && p.supports.includes(workload);

  const free = candidates
    .filter((p) => p.tier === "free_api" && supports(p))
    .filter((p) => typeof p.remainingFreeCredits === "number" && p.remainingFreeCredits > 0)
    .sort((a, b) => (b.remainingFreeCredits ?? 0) - (a.remainingFreeCredits ?? 0));

  if (free.length) {
    return {
      providerId: free[0].id,
      tier: "free_api",
      reason: "Configured free provider has verified remaining quota.",
    };
  }

  const local = candidates.find((p) => p.tier === "ollama" && supports(p));
  if (local) {
    return {
      providerId: local.id,
      tier: "ollama",
      reason: "No eligible free API quota; use local Ollama without provider charges.",
    };
  }

  const paid = candidates
    .filter((p) => p.tier === "paid_api" && supports(p))
    .filter((p) => p.ownerEnabled === true && p.ownerApprovedForThisRun === true)
    .filter((p) => typeof p.estimatedCostCents === "number")
    .filter((p) => typeof p.dailyBudgetRemainingCents === "number")
    .filter((p) => (p.estimatedCostCents ?? Infinity) <= (p.dailyBudgetRemainingCents ?? -1))
    .sort((a, b) => (a.estimatedCostCents ?? Infinity) - (b.estimatedCostCents ?? Infinity));

  if (paid.length) {
    return {
      providerId: paid[0].id,
      tier: "paid_api",
      reason: "Owner enabled this paid provider, approved this run, and budget covers estimated cost.",
    };
  }

  return null;
}
