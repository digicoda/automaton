import { describe, expect, it } from "vitest";
import { buildLeadReview } from "./lead-review.js";
import { qualifyLead } from "./lead.js";
import type { ResearchRecord } from "../research/types.js";
const record: ResearchRecord = {
  recordId: "review-1", recordType: "company", title: "WordPress website speed and technical SEO audit",
  organization: "Example Ltd", summary: "Publicly documented WordPress speed issue",
  country: "Pakistan", region: "Islamabad", remoteStatus: null, industry: "Retail", roleOrCategory: "WordPress",
  publishedAt: "2026-12-01T00:00:00.000Z", updatedAt: null, retrievedAt: "2026-12-02T00:00:00.000Z",
  sourceId: "source", sourceName: "Public source", sourceUrl: "https://example.com/company", attribution: "Public source",
  evidence: [
    { field: "organization", sourceUrl: "https://example.com/company", excerpt: "Example Ltd", observedAt: "2026-12-02T00:00:00.000Z" },
    { field: "website", sourceUrl: "https://example.com/company", excerpt: "https://example.com", observedAt: "2026-12-02T00:00:00.000Z" },
    { field: "technical_issue", sourceUrl: "https://example.com/company", excerpt: "Slow WordPress website", observedAt: "2026-12-02T00:00:00.000Z" },
    { field: "request", sourceUrl: "https://example.com/company", excerpt: "Explicit request for WordPress speed help", observedAt: "2026-12-02T00:00:00.000Z" },
  ], confidence: "high", limitations: [],
};
describe("lead review", () => {
  it("promotes only verified, evidence-backed, service-matched leads to proposal-draft readiness", () => {
    const lead = qualifyLead({ record, configuredServices: ["wordpress"], verifiedOrganization: true,
      verifiedWebsite: true, observedTechnicalIssue: true, explicitServiceRequest: true, evidenceReviewedAt: "2026-12-03T00:00:00.000Z",
      signalEvidenceFields: { observedTechnicalIssue: ["technical_issue"], explicitServiceRequest: ["request"] } });
    const review = buildLeadReview(lead);
    expect(review.status).toBe("qualified_for_proposal_draft");
    expect(review.contactPermission).toBe("not_established");
    expect(review.evidenceCoverage.datedHttps).toBe(4);
  });
  it("keeps unverified leads in research rather than promoting them", () => {
    const lead = qualifyLead({ record: { ...record, evidence: [] }, configuredServices: ["wordpress"] });
    const review = buildLeadReview(lead);
    expect(review.status).toBe("research_required");
    expect(review.blockers.length).toBeGreaterThan(0);
    expect(review.contactPermission).toBe("not_established");
  });
});
