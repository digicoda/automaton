import { describe, expect, it } from "vitest";
import { buildClientResearchBrief } from "./client-brief.js";
import type { QualifiedLead } from "./lead.js";

const lead = {
  id: "lead-1", organization: "Example Ltd", title: "Public website request",
  sourceId: "public", sourceName: "Public source", sourceUrl: "https://example.com/request",
  retrievedAt: "2026-12-01T00:00:00.000Z", matchedServices: [], verification: "partially_verified",
  assessment: { score: 0, band: "low", reasons: [], limitations: [] },
  evidence: [
    { field: "organization", sourceUrl: "https://example.com/request", excerpt: "Example Ltd", observedAt: "2026-12-01T00:00:00.000Z" },
    { field: "private", sourceUrl: "http://unsafe.example", excerpt: "discard", observedAt: "invalid" },
  ],
  limitations: [],
} as unknown as QualifiedLead;

describe("buildClientResearchBrief", () => {
  it("rejects an invalid primary source URL", () => {
    expect(() => buildClientResearchBrief({ ...lead, sourceUrl: "http://example.com" })).toThrow(/HTTPS source/);
  });

  it("keeps only dated HTTPS evidence and explicitly lists unknowns", () => {
    const brief = buildClientResearchBrief(lead);
    expect(brief.evidenceFacts).toHaveLength(1);
    expect(brief.evidenceFacts[0].value).toBe("Example Ltd");
    expect(brief.unknowns).toContain("budget");
    expect(brief.reviewWarnings.some((warning) => warning.includes("consent"))).toBe(true);
  });
});
