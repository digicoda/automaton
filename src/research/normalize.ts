export type ResearchRecordType = "job" | "company" | "market_signal" | "resource";

export type ResearchConfidence = "low" | "medium" | "high";

export interface ResearchEvidence {
  field: string;
  sourceUrl: string;
  excerpt: string;
  observedAt: string;
}

export interface ResearchRecord {
  recordId: string;
  recordType: ResearchRecordType;
  title: string;
  organization: string | null;
  summary: string | null;
  country: string | null;
  region: string | null;
  remoteStatus: string | null;
  industry: string | null;
  roleOrCategory: string | null;
  publishedAt: string | null;
  updatedAt: string | null;
  retrievedAt: string;
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  attribution: string;
  evidence: ResearchEvidence[];
  confidence: ResearchConfidence;
  limitations: string[];
}

export interface ResearchNormalizationOptions {
  /** Exact hostnames approved by the source connector; subdomains are not implicitly trusted. */
  allowedSourceHosts: readonly string[];
  retrievedAt?: string;
}

export interface ResearchDeduplicationResult {
  records: ResearchRecord[];
  duplicatesRemoved: number;
}

export function normalizeResearchRecords(
  input: readonly unknown[],
  options: ResearchNormalizationOptions,
): ResearchRecord[] {
  return input.flatMap((item) => {
    const record = normalizeResearchRecord(item, options);
    return record ? [record] : [];
  });
}

export function normalizeResearchRecord(
  input: unknown,
  options: ResearchNormalizationOptions,
): ResearchRecord | null {
  if (!isRecord(input)) return null;

  const recordType = asRecordType(input.recordType);
  const recordId = cleanText(input.recordId, 160);
  const title = cleanText(input.title, 240);
  const sourceId = cleanText(input.sourceId, 80);
  const sourceName = cleanText(input.sourceName, 120);
  const sourceUrl = safeApprovedUrl(input.sourceUrl, options.allowedSourceHosts);
  const retrievedAt = validDate(input.retrievedAt) ?? validDate(options.retrievedAt);

  if (!recordType || !recordId || !title || !sourceId || !sourceName || !sourceUrl || !retrievedAt) return null;

  const evidence = Array.isArray(input.evidence)
    ? input.evidence.slice(0, 10).flatMap((item) => {
        if (!isRecord(item)) return [];
        const field = cleanText(item.field, 80);
        const evidenceUrl = safeApprovedUrl(item.sourceUrl, options.allowedSourceHosts);
        const excerpt = cleanText(item.excerpt, 1_000);
        const observedAt = validDate(item.observedAt);
        return field && evidenceUrl && observedAt
          ? [{ field, sourceUrl: evidenceUrl, excerpt, observedAt }]
          : [];
      })
    : [];

  const confidence = input.confidence === "high" || input.confidence === "medium"
    ? input.confidence
    : "low";

  return {
    recordId,
    recordType,
    title,
    organization: nullableText(input.organization, 160),
    summary: nullableText(input.summary, 2_000),
    country: nullableText(input.country, 100),
    region: nullableText(input.region, 100),
    remoteStatus: nullableText(input.remoteStatus, 80),
    industry: nullableText(input.industry, 120),
    roleOrCategory: nullableText(input.roleOrCategory, 160),
    publishedAt: validDate(input.publishedAt),
    updatedAt: validDate(input.updatedAt),
    retrievedAt,
    sourceId,
    sourceName,
    sourceUrl,
    attribution: cleanText(input.attribution, 240) || sourceName,
    evidence,
    confidence,
    limitations: Array.isArray(input.limitations)
      ? input.limitations.slice(0, 20).flatMap((item) => {
          const value = cleanText(item, 240);
          return value ? [value] : [];
        })
      : [],
  };
}

export function deduplicateResearchRecords(
  records: readonly ResearchRecord[],
): ResearchDeduplicationResult {
  const seen = new Set<string>();
  const result: ResearchRecord[] = [];
  let duplicatesRemoved = 0;

  for (const record of records) {
    const key = record.sourceUrl
      ? `url:${canonicalizeUrl(record.sourceUrl)}`
      : `id:${record.sourceId}:${record.recordId}`;
    if (seen.has(key)) {
      duplicatesRemoved += 1;
      continue;
    }
    seen.add(key);
    result.push(record);
  }

  return { records: result, duplicatesRemoved };
}

function canonicalizeUrl(value: string): string {
  const url = new URL(value);
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_.+|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
  }
  return url.toString();
}

function safeApprovedUrl(value: unknown, allowedHosts: readonly string[]): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return null;
    if (!allowedHosts.includes(url.hostname.toLowerCase())) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function validDate(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

function nullableText(value: unknown, maxLength: number): string | null {
  const text = cleanText(value, maxLength);
  return text || null;
}

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/<\s*(script|style)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .trim()
    .slice(0, maxLength);
}

function asRecordType(value: unknown): ResearchRecordType | null {
  return value === "job" || value === "company" || value === "market_signal" || value === "resource"
    ? value
    : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
