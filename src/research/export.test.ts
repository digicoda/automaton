import { describe, expect, it } from "vitest";
import { toOpportunityCsv, toOpportunityMarkdown } from "./export.js";

const row = {
  recordType: "job", title: "=HYPERLINK(\"https://evil.example\")",
  organization: "Example, Inc.", summary: "Line one\nLine two", country: null,
  location: "Worldwide", category: "AI", publishedAt: null,
  opportunityType: "ai_product_or_agent", paymentStatus: "verify terms",
  source: "Jobicy", sourceUrl: "https://jobicy.com/jobs/1", attribution: "Source: Jobicy",
  confidence: "medium", limitations: ["Verify eligibility"]
};

describe("opportunity report exports", () => {
  it("produces spreadsheet-safe CSV with escaped quotes and stable headers", () => {
    const csv = toOpportunityCsv([row]);
    expect(csv.split("\r\n")).toHaveLength(2);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain('"Example, Inc."');
    expect(csv).toContain("Line one Line two");
  });
  it("creates an evidence-linked Markdown report with coverage and cautions", () => {
    const markdown = toOpportunityMarkdown({
      keyword: "AI automation", generatedAt: "2026-12-18T12:00:00Z", rows: [row],
      channels: [{ name: "WantBuilt", url: "https://wantbuilt.com/en/requests", category: "Software projects", access: "Browse freely", caution: "No escrow" }],
      coverage: [{ sourceName: "Jobicy", status: "completed", accepted: 1, note: "Remote jobs" }]
    });
    expect(markdown).toContain("[Jobicy](https://jobicy.com/jobs/1)");
    expect(markdown).toContain("Source coverage");
    expect(markdown).toContain("No escrow");
    expect(markdown).toContain("not guaranteed income");
  });
});
