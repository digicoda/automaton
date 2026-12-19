export interface OpportunityExportRow {
  recordType: string;
  title: string;
  organization?: string | null;
  summary?: string | null;
  country?: string | null;
  location?: string | null;
  category?: string | null;
  publishedAt?: string | null;
  opportunityType: string;
  paymentStatus: string;
  source: string;
  sourceUrl: string;
  attribution: string;
  confidence: string;
  skillFitSummary?: string | null;
  limitations: readonly string[];
}

export interface ManualOpportunityChannel {
  name: string;
  url: string;
  category: string;
  access: string;
  caution: string;
}

export function toOpportunityCsv(rows: readonly OpportunityExportRow[]): string {
  const headers = [
    "record_type", "title", "organization", "summary", "country", "location",
    "category", "published_at", "opportunity_type", "payment_status", "source",
    "source_url", "attribution", "confidence", "skill_fit_summary", "limitations",
  ];
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) {
    lines.push([
      row.recordType, row.title, row.organization, row.summary, row.country, row.location,
      row.category, row.publishedAt, row.opportunityType, row.paymentStatus, row.source,
      row.sourceUrl, row.attribution, row.confidence, row.skillFitSummary, row.limitations.join("; "),
    ].map(csvCell).join(","));
  }
  return lines.join("\r\n");
}

export function toOpportunityMarkdown(input: {
  keyword: string;
  generatedAt: string;
  rows: readonly OpportunityExportRow[];
  channels: readonly ManualOpportunityChannel[];
  coverage: readonly { sourceName: string; status: string; note?: string | null; accepted?: number }[];
}): string {
  const lines = [
    "# Opportunity Research Report",
    "",
    "- Search: " + markdownText(input.keyword),
    "- Generated: " + markdownText(input.generatedAt),
    "- Results: " + input.rows.length,
    "",
    "## Research results",
    "",
  ];
  if (input.rows.length === 0) lines.push("No matching records were found. Review source coverage below; unknown geography is not guessed.");
  for (const row of input.rows) {
    lines.push(
      "### " + markdownText(row.title),
      "",
      "- Type: " + markdownText(row.opportunityType),
      "- Payment status: " + markdownText(row.paymentStatus),
      "- Organization: " + markdownText(row.organization || "Unknown"),
      "- Location: " + markdownText(row.location || row.country || "Unknown"),
      "- Source: [" + markdownText(row.source) + "](" + safeMarkdownUrl(row.sourceUrl) + ")",
      "- Confidence: " + markdownText(row.confidence),
      ...(row.skillFitSummary ? ["- Skill fit: " + markdownText(row.skillFitSummary)] : []),
      "",
      markdownText(row.summary || "No description supplied by source."),
      "",
      "Limitations: " + markdownText(row.limitations.join("; ") || "None supplied."),
      "",
    );
  }
  lines.push("## Source coverage", "");
  for (const item of input.coverage) {
    lines.push("- " + markdownText(item.sourceName) + ": " + markdownText(item.status) + " (" + String(item.accepted ?? 0) + " accepted). " + markdownText(item.note || ""));
  }
  lines.push("", "## Manual earning channels", "");
  for (const channel of input.channels) {
    lines.push("- [" + markdownText(channel.name) + "](" + safeMarkdownUrl(channel.url) + ") — " + markdownText(channel.category) + " Access: " + markdownText(channel.access) + " Caution: " + markdownText(channel.caution));
  }
  lines.push("", "## Important", "", "Listings are leads, not guaranteed income. Verify eligibility, current status, payment terms and legitimacy on the original source. No application or outreach was performed.");
  return lines.join("\n");
}

function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""').replace(/\r\n|\r|\n/g, " ") + '"';
}

function markdownText(value: string): string {
  return value.replace(/[|]/g, "\\|").replace(/\r\n|\r|\n/g, " ").trim();
}

function safeMarkdownUrl(value: string): string {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.toString().replace(/[()]/g, "") : "";
  } catch { return ""; }
}
