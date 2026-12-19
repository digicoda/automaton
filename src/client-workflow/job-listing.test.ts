import { describe, expect, it } from "vitest";
import { extractJobRequirementsFromFullListing } from "./job-listing.js";
import type { ResearchRecord } from "../research/types.js";
const job = {
  recordId: "job-full", recordType: "job", title: "Web Developer", organization: null,
  summary: null, country: "Pakistan", region: null, remoteStatus: null, industry: null,
  roleOrCategory: "Engineering", publishedAt: null, updatedAt: null,
  retrievedAt: "2026-12-01T00:00:00.000Z", sourceId: "test", sourceName: "Test",
  sourceUrl: "https://example.com/job", attribution: "Test", evidence: [], confidence: "medium", limitations: [],
} as unknown as ResearchRecord;
describe("full job listing extraction", () => {
  it("finds explicit skills in the supplied full listing, not only title/summary fields", () => {
    const result = extractJobRequirementsFromFullListing(job,
      "Responsibilities include delivery. Python is required. WordPress is a bonus.");
    expect(result.requirements.find((item) => item.skill === "Python")?.strength).toBe("explicit");
    expect(result.requirements.find((item) => item.skill === "WordPress")?.strength).toBe("mentioned");
    expect(result.listingTextAnalyzed).toBe(true);
    expect(result.truncated).toBe(false);
  });
  it("applies a strict 12k cap and reports truncation", () => {
    const text = "General role information. " + "x".repeat(12_500);
    const result = extractJobRequirementsFromFullListing(job, text);
    expect(result.charactersAnalyzed).toBe(12_000);
    expect(result.truncated).toBe(true);
    expect(result.limitations.some((item) => item.includes("12,000 characters"))).toBe(true);
  });
  it("rejects empty listing text", () => {
    expect(() => extractJobRequirementsFromFullListing(job, " ")).toThrow();
  });
});
