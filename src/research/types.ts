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
