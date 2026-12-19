import { describe, expect, it } from "vitest";
import { extractJobRequirements } from "./job-requirements.js";
import type { ResearchRecord } from "../research/types.js";

const base = {
  recordId: "job-req-1", recordType: "job", title: "AI Automation Developer",
  organization: null, summary: "Experience with Python and n8n is required. WordPress is a bonus.",
  country: null, region: null, remoteStatus: null, industry: "Software",
  roleOrCategory: "Engineering", publishedAt: null, updatedAt: null,
  retrievedAt: "2026-12-19T00:00:00.000Z", sourceId: "test", sourceName: "Test",
  sourceUrl: "https://example.com/job", attribution: "Test source", evidence: [],
  confidence: "medium", limitations: [],
} as ResearchRecord;

describe("structured job requirement extraction", () => {
  it("extracts supported skill phrases with field-level evidence", () => {
    const result = extractJobRequirements(base);
    expect(result.requirements.map((item) => item.skill)).toEqual(expect.arrayContaining(["Python", "Workflow automation", "WordPress"]));
    expect(result.requirements.find((item) => item.skill === "Python")?.strength).toBe("explicit");
    expect(result.requirements.find((item) => item.skill === "WordPress")?.strength).toBe("mentioned");
    expect(result.requirements.find((item) => item.skill === "Python")?.fields).toContain("summary");
  });

  it("keeps confidence low when listing fields are sparse or no skill is found", () => {
    const sparse = { ...base, summary: null, roleOrCategory: null, industry: null };
    expect(extractJobRequirements(sparse).confidence).toBe("low");
    const empty = { ...base, title: "General assistant", summary: "Work with a friendly team." };
    expect(extractJobRequirements(empty).requirements).toHaveLength(0);
    expect(extractJobRequirements(empty).confidence).toBe("low");
  });

  it("does not match partial tokens or infer requirements from unrelated words", () => {
    const result = extractJobRequirements({ ...base, title: "Reacting to customer feedback", summary: "Basic support role." });
    expect(result.requirements.some((item) => item.skill === "React")).toBe(false);
  });

  it("bounds evidence and preserves explicit limitations", () => {
    const result = extractJobRequirements({ ...base, summary: "Experience with WordPress is required. ".repeat(500) });
    expect(result.requirements.every((item) => item.evidence.length <= 600)).toBe(true);
    expect(result.limitations.some((item) => item.includes("Human review"))).toBe(true);
  });
});
