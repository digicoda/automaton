import { describe, expect, it } from "vitest";
import {
  deduplicateResearchRecords,
  normalizeResearchRecord,
  normalizeResearchRecords,
} from "./normalize.js";

const options = { allowedSourceHosts: ["jobicy.com"], retrievedAt: "2026-12-18T12:00:00Z" };
const valid = {
  recordId: "job-42",
  recordType: "job",
  title: "WordPress Developer",
  organization: "Example Studio",
  summary: "<p>Build <strong>websites</strong>.</p><script>alert(1)</script>",
  country: "Pakistan",
  region: "Remote",
  sourceId: "jobicy",
  sourceName: "Jobicy",
  sourceUrl: "https://jobicy.com/jobs/wordpress-role?utm_source=test",
  attribution: "Source: Jobicy",
  publishedAt: "2026-12-17T10:00:00Z",
  evidence: [{
    field: "title",
    sourceUrl: "https://jobicy.com/jobs/wordpress-role",
    excerpt: "WordPress Developer",
    observedAt: "2026-12-18T12:00:00Z",
  }],
};

describe("research normalization", () => {
  it("normalizes valid records, strips markup, and retains provenance", () => {
    const result = normalizeResearchRecord(valid, options);
    expect(result).not.toBeNull();
    expect(result?.summary).toBe("Build websites.");
    expect(result?.sourceName).toBe("Jobicy");
    expect(result?.sourceUrl).toContain("jobicy.com/jobs/wordpress-role");
    expect(result?.evidence).toHaveLength(1);
    expect(result?.retrievedAt).toBe("2026-12-18T12:00:00.000Z");
  });

  it("rejects unknown source hosts, non-HTTPS URLs, and incomplete records", () => {
    expect(normalizeResearchRecord({ ...valid, sourceUrl: "https://example.com/listing" }, options)).toBeNull();
    expect(normalizeResearchRecord({ ...valid, sourceUrl: "http://jobicy.com/listing" }, options)).toBeNull();
    expect(normalizeResearchRecord({ ...valid, title: "" }, options)).toBeNull();
    expect(normalizeResearchRecord({ ...valid, sourceUrl: "https://user:pass@jobicy.com/listing" }, options)).toBeNull();
  });

  it("keeps unknown facts null and drops invalid evidence instead of guessing", () => {
    const result = normalizeResearchRecord({
      ...valid,
      country: undefined,
      publishedAt: "not-a-date",
      evidence: [{ field: "salary", sourceUrl: "https://evil.example/data", excerpt: "USD 1m", observedAt: "invalid" }],
    }, options);
    expect(result?.country).toBeNull();
    expect(result?.publishedAt).toBeNull();
    expect(result?.evidence).toEqual([]);
  });

  it("rejects records without a verifiable retrieval timestamp", () => {
    expect(normalizeResearchRecord(valid, { allowedSourceHosts: ["jobicy.com"] })).toBeNull();
  });

  it("normalizes batches while skipping malformed external records", () => {
    expect(normalizeResearchRecords([valid, null, { ...valid, recordType: "unknown" }], options)).toHaveLength(1);
  });
});

describe("research deduplication", () => {
  it("deduplicates exact source URLs after removing tracking parameters", () => {
    const first = normalizeResearchRecord(valid, options)!;
    const second = normalizeResearchRecord({
      ...valid,
      recordId: "job-43",
      sourceUrl: "https://jobicy.com/jobs/wordpress-role?utm_campaign=mail",
    }, options)!;
    const result = deduplicateResearchRecords([first, second]);
    expect(result.records).toHaveLength(1);
    expect(result.duplicatesRemoved).toBe(1);
  });

  it("does not merge records solely because titles or organizations match", () => {
    const first = normalizeResearchRecord(valid, options)!;
    const second = normalizeResearchRecord({
      ...valid,
      recordId: "job-43",
      sourceUrl: "https://jobicy.com/jobs/another-role",
    }, options)!;
    const result = deduplicateResearchRecords([first, second]);
    expect(result.records).toHaveLength(2);
    expect(result.duplicatesRemoved).toBe(0);
  });
});
