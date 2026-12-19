import { describe, expect, it } from "vitest";
import { attachMarketPricingGuidance } from "./proposal-pricing.js";
import { createProposalDraft } from "./proposal.js";
import type { QualifiedLead } from "./lead.js";
const lead = {
  id: "lead-pricing", sourceRecordId: "lead-pricing", organization: "Example Ltd", title: "Website request",
  sourceUrl: "https://example.com", sourceId: "test", sourceName: "Test", retrievedAt: "2026-12-01T00:00:00.000Z",
  matchedServices: ["wordpress"], verification: "partially_verified", evidence: [],
  assessment: { score: 30, band: "low", reasons: [], limitations: [] }, limitations: [],
} as unknown as QualifiedLead;
const proposal = createProposalDraft({
  lead, service: "WordPress website", objective: "Build an agreed business website.",
  scope: ["Build five pages"], deliverables: ["Responsive website"],
  milestones: [{ name: "Build", acceptanceCriteria: ["Pages approved"] }],
  exclusions: ["Hosting"], assumptions: ["Client supplies content"],
});
describe("proposal market guidance", () => {
  it("shows benchmark separately without setting the actual quote price", () => {
    const result = attachMarketPricingGuidance(proposal, "wordpress_business_site", "Islamabad, Pakistan");
    expect(result.marketPricingSuggestion.minimum).toBe(30000);
    expect(result.marketPricingSuggestion.maximum).toBe(120000);
    expect(result.price).toBeNull();
    expect(result.ownerReviewRequired).toBe(true);
  });
});
