import type { ProposalDraft } from "./proposal.js";
import { suggestMarketPricing, type PricingService, type PricingSuggestion, type PricingSuggestionInput } from "./pricing.js";
export interface ProposalWithMarketGuidance extends ProposalDraft {
  /** Market comparison and cost-floor guidance; never copied into the owner-entered price field. */
  marketPricingSuggestion: PricingSuggestion;
}
/** Adds client-market guidance; actual price and timeline remain owner-entered. */
export function attachMarketPricingGuidance(
  proposal: ProposalDraft,
  service: PricingService,
  marketLocation: string,
  scopeSummary?: string,
  pricingOptions: Omit<PricingSuggestionInput, "service" | "location" | "scopeSummary"> = {},
): ProposalWithMarketGuidance {
  return {
    ...proposal,
    marketPricingSuggestion: suggestMarketPricing({ ...pricingOptions, service, location: marketLocation, scopeSummary }),
  };
}
