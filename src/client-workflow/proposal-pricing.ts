import type { ProposalDraft } from "./proposal.js";
import { suggestMarketPricing, type PricingService, type PricingSuggestion } from "./pricing.js";
export interface ProposalWithMarketGuidance extends ProposalDraft {
  /** Advisory benchmark only; never copied into the owner-entered price field. */
  marketPricingSuggestion: PricingSuggestion;
}
/** Adds a sourced price band and indicative duration; actual quote remains owner-entered. */
export function attachMarketPricingGuidance(
  proposal: ProposalDraft, service: PricingService, marketLocation: string, scopeSummary?: string,
): ProposalWithMarketGuidance {
  return { ...proposal, marketPricingSuggestion: suggestMarketPricing({ service, location: marketLocation, scopeSummary }) };
}
