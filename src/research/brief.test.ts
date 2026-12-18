import { describe, expect, it } from "vitest";
import { validateResearchBrief } from "./brief.js";

describe("research brief validation", () => {
  it("accepts a minimal brief with conservative defaults", () => {
    const result = validateResearchBrief({ topic: "WordPress developer opportunities" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.brief.maxResults).toBe(25);
    expect(result.brief.recordTypes).toEqual(["job"]);
    expect(result.brief.countries).toEqual([]);
  });

  it("normalizes filters and dates without broadening the requested geography", () => {
    const result = validateResearchBrief({
      topic: "Web development agencies",
      countries: ["Pakistan", " pakistan ", "United Arab Emirates"],
      industries: ["Web development"],
      keywords: ["WordPress", "PrestaShop"],
      recordTypes: ["company", "market_signal"],
      publishedAfter: "2026-01-01",
      publishedBefore: "2026-12-01",
      language: "en",
      maxResults: 40,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.brief.countries).toEqual(["Pakistan", "United Arab Emirates"]);
    expect(result.brief.recordTypes).toEqual(["company", "market_signal"]);
    expect(result.brief.maxResults).toBe(40);
  });

  it("rejects invalid topic, excessive filters, unsupported record types and result bounds", () => {
    expect(validateResearchBrief({ topic: "x" }).ok).toBe(false);
    expect(validateResearchBrief({ topic: "Valid topic", maxResults: 101 }).ok).toBe(false);
    expect(validateResearchBrief({ topic: "Valid topic", recordTypes: ["person"] }).ok).toBe(false);
    expect(validateResearchBrief({ topic: "Valid topic", countries: Array(21).fill("Pakistan") }).ok).toBe(false);
  });

  it("rejects inverted or malformed date windows", () => {
    expect(validateResearchBrief({
      topic: "Valid topic",
      publishedAfter: "2026-12-01",
      publishedBefore: "2026-01-01",
    }).ok).toBe(false);
    expect(validateResearchBrief({ topic: "Valid topic", publishedAfter: "not-a-date" }).ok).toBe(false);
  });

  it("does not accept extra values that could silently change scope", () => {
    const result = validateResearchBrief({ topic: "Local jobs", countries: ["Pakistan"] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.brief.countries).toEqual(["Pakistan"]);
    expect(result.brief.regions).toEqual([]);
  });
});
