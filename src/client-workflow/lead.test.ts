import { describe, expect, it } from "vitest";
import { qualifyLead } from "./lead.js";
import type { ResearchRecord } from "../research/types.js";

const record: ResearchRecord = {
  recordId: "lead-1", recordType: "company", title: "WordPress website speed and SEO audit",
  organization: "Example Ltd", summary: "Public request for a WordPress speed review",
  country: "Pakistan", region: "Punjab", remoteStatus: null, industry: "Retail",
  roleOrCategory: "WordPress", publishedAt: "2026-12-01T00:00:00.000Z", updatedAt: null,
  retrievedAt: "2026-12-02T00:00:00.000Z", sourceId: "test", sourceName: "Test source",
  sourceUrl: "https://example.com/request", attribution: "Test source",
  evidence: [
    { field: "organization", sourceUrl: "https://example.com/request", excerpt: "Example Ltd", observedAt: "2026-12-02T00:00:00.000Z" },
    { field: "title", sourceUrl: "https://example.com/request", excerpt: "WordPress website speed and SEO audit", observedAt: "2026-12-02T00:00:00.000Z" },
    { field: "request", sourceUrl: "https://example.com/request", excerpt: "Public request for a relevant service", observedAt: "2026-12-02T00:00:00.000Z" },
  ],
  confidence: "high", limitations: [],
};

describe("qualifyLead", () => {
  it("matches only owner-configured services and scores supplied evidence", () => {
    const lead = qualifyLead({
      record, configuredServices: ["wordpress", "technical_seo"], explicitServiceRequest: true,
      verifiedOrganization: true, evidenceReviewedAt: "2026-12-03T00:00:00.000Z",
      signalEvidenceFields: { explicitServiceRequest: ["request"] },
    });
    expect(lead.matchedServices).toEqual(["wordpress", "technical_seo"]);
    expect(lead.assessment.score).toBe(60);
    expect(lead.verification).toBe("verified");
  });

  it("does not infer service fit or verified facts from absent evidence", () => {
    const lead = qualifyLead({ record: { ...record, evidence: [] }, configuredServices: ["magento"] });
    expect(lead.matchedServices).toEqual([]);
    expect(lead.assessment.score).toBe(0);
    expect(lead.verification).toBe("unverified");
    expect(lead.limitations.some((item) => item.includes("budget"))).toBe(true);
  });

  it("ignores positive signal flags unless matching evidence fields are supplied", () => {
    const lead = qualifyLead({
      record, configuredServices: [], explicitServiceRequest: true, observedTechnicalIssue: true,
    });
    expect(lead.assessment.score).toBe(0);
  });

  it("does not mark a non-company record as a verified organization", () => {
    const lead = qualifyLead({
      record: { ...record, recordType: "job" }, configuredServices: [], verifiedOrganization: true,
      evidenceReviewedAt: "2026-12-03T00:00:00.000Z",
    });
    expect(lead.verification).toBe("partially_verified");
    expect(lead.assessment.reasons).not.toContain("The organization identity is verified by a reliable public source.");
  });
});
