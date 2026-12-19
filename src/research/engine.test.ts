import { describe, expect, it, vi } from "vitest";
import { validateResearchBrief } from "./brief.js";
import { runResearch, type ResearchSource } from "./engine.js";

const retrievedAt = "2026-12-18T12:00:00Z";
const brief = (overrides: Record<string, unknown> = {}) => {
  const result = validateResearchBrief({ topic: "WordPress developer", ...overrides });
  if (!result.ok) throw new Error(result.errors.join("; "));
  return result.brief;
};
const item = (id: string, url = `https://jobs.example/${id}`) => ({
  recordId: id,
  recordType: "job",
  title: `Job ${id}`,
  sourceId: "fixture",
  sourceName: "Fixture",
  sourceUrl: url,
  attribution: "Fixture source",
  retrievedAt,
  evidence: [],
});
const source = (overrides: Partial<ResearchSource> = {}): ResearchSource => ({
  id: "fixture",
  name: "Fixture",
  enabled: true,
  supportedRecordTypes: ["job"],
  supportedCountries: null,
  allowedSourceHosts: ["jobs.example"],
  coverageNote: "Synthetic fixture source.",
  search: vi.fn(async () => [item("one")]),
  normalize: (value) => value,
  ...overrides,
});

describe("research aggregation and coverage", () => {
  it("collects normalized results and reports per-source coverage", async () => {
    const first = source();
    const result = await runResearch(brief(), [first], { retrievedAt });
    expect(result.records).toHaveLength(1);
    expect(result.records[0]?.recordId).toBe("one");
    expect(result.coverage[0]).toMatchObject({ status: "completed", retrievedCount: 1, acceptedCount: 1 });
    expect(result.sourcesAttempted).toBe(1);
  });

  it("keeps disabled sources disabled and does not call them", async () => {
    const disabled = source({ enabled: false });
    const result = await runResearch(brief(), [disabled], { retrievedAt });
    expect(disabled.search).not.toHaveBeenCalled();
    expect(result.coverage[0]?.status).toBe("disabled");
    expect(result.sourcesSkipped).toBe(1);
  });

  it("skips a source when its declared country coverage does not match", async () => {
    const pakistanOnly = source({ supportedCountries: ["Pakistan"] });
    const result = await runResearch(brief({ countries: ["Canada"] }), [pakistanOnly], { retrievedAt });
    expect(pakistanOnly.search).not.toHaveBeenCalled();
    expect(result.coverage[0]?.countryCoverage).toBe("not_covered");
    expect(result.coverage[0]?.status).toBe("unsupported");
  });

  it("reports partial country coverage when only some requested countries are supported", async () => {
    const partial = source({ supportedCountries: ["Pakistan"] });
    const result = await runResearch(brief({ countries: ["Pakistan", "Canada"] }), [partial], { retrievedAt });
    expect(result.coverage[0]?.countryCoverage).toBe("partial");
  });

  it("does not broaden explicit country, region, or industry filters when fields are unknown", async () => {
    const scoped = source({
      search: vi.fn(async () => [
        { ...item("country-unknown"), country: null },
        { ...item("region-unknown"), country: "Pakistan", region: null },
        { ...item("industry-unknown"), country: "Pakistan", region: "Punjab", industry: null },
        { ...item("match"), country: "Pakistan", region: "Punjab", industry: "Web development" },
      ]),
    });
    const result = await runResearch(brief({
      countries: ["Pakistan"],
      regions: ["Punjab"],
      industries: ["Web development"],
    }), [scoped], { retrievedAt });
    expect(result.records.map((record) => record.recordId)).toEqual(["match"]);
    expect(result.invalidRecords).toBe(3);
  });

  it("marks unknown country coverage instead of claiming worldwide coverage", async () => {
    const unknown = source({ supportedCountries: null });
    const result = await runResearch(brief({ countries: ["Pakistan"] }), [unknown], { retrievedAt });
    expect(result.coverage[0]?.countryCoverage).toBe("unknown");
  });

  it("rejects records with unapproved hosts", async () => {
    const many = source({ search: vi.fn(async () => [item("one"), item("two"), {
      ...item("bad", "https://evil.example/steal"),
    }]) });
    const result = await runResearch(brief({ maxResults: 5 }), [many], { retrievedAt });
    expect(result.records).toHaveLength(2);
    expect(result.invalidRecords).toBe(1);
  });

  it("applies the global result limit across approved sources", async () => {
    const first = source({ id: "first", search: vi.fn(async () => [item("one"), item("two")]) });
    const second = source({ id: "second", search: vi.fn(async () => [item("three"), item("four")]) });
    const result = await runResearch(brief({ maxResults: 3 }), [first, second], { retrievedAt });
    expect(result.records).toHaveLength(3);
  });

  it("reports unsupported requested record types per source", async () => {
    const jobsOnly = source();
    const result = await runResearch(brief({ recordTypes: ["job", "company"] }), [jobsOnly], { retrievedAt });
    expect(result.coverage[0]?.supportedRecordTypes).toEqual(["job"]);
    expect(result.coverage[0]?.unsupportedRecordTypes).toEqual(["company"]);
  });

  it("does not broaden explicit date windows when a source omits publication dates", async () => {
    const noDate = source({ search: vi.fn(async () => [item("unknown-date")]) });
    const result = await runResearch(brief({ publishedAfter: "2026-01-01" }), [noDate], { retrievedAt });
    expect(result.records).toHaveLength(0);
    expect(result.invalidRecords).toBe(1);
  });

  it("deduplicates exact canonical URLs across sources", async () => {
    const a = source({ id: "a", search: vi.fn(async () => [item("a", "https://jobs.example/same?utm_source=a")]) });
    const b = source({ id: "b", search: vi.fn(async () => [item("b", "https://jobs.example/same?utm_source=b")]) });
    const result = await runResearch(brief(), [a, b], { retrievedAt });
    expect(result.records).toHaveLength(1);
    expect(result.duplicatesRemoved).toBe(1);
  });

  it("isolates a failed source and continues to the next approved source", async () => {
    const failed = source({ id: "failed", search: vi.fn(async () => { throw new Error("private upstream response"); }) });
    const healthy = source({ id: "healthy" });
    const result = await runResearch(brief(), [failed, healthy], { retrievedAt });
    expect(result.coverage.map((entry) => entry.status)).toEqual(["failed", "completed"]);
    expect(result.records).toHaveLength(1);
  });

  it("bounds source timeouts and continues after timeout", async () => {
    const slow = source({ id: "slow", timeoutMs: 5, search: vi.fn(() => new Promise<readonly unknown[]>(() => undefined)) });
    const healthy = source({ id: "healthy" });
    const result = await runResearch(brief(), [slow, healthy], { retrievedAt });
    expect(result.coverage.map((entry) => entry.status)).toEqual(["failed", "completed"]);
  });

  it("honors cancellation between sources", async () => {
    const controller = new AbortController();
    const first = source({ search: vi.fn(async () => { controller.abort(); return [item("one")]; }) });
    const second = source({ id: "second" });
    const result = await runResearch(brief(), [first, second], { signal: controller.signal, retrievedAt });
    expect(second.search).not.toHaveBeenCalled();
    expect(result.cancelled).toBe(true);
  });

  it("rejects excessive source fan-out", async () => {
    await expect(runResearch(brief(), Array.from({ length: 11 }, (_, index) => source({ id: String(index) })), { retrievedAt }))
      .rejects.toThrow("At most 10");
  });
});
