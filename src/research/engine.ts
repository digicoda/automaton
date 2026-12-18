import type { ResearchBrief } from "./brief.js";
import { deduplicateResearchRecords, normalizeResearchRecord } from "./normalize.js";
import type { ResearchRecord, ResearchRecordType } from "./types.js";

export type ResearchSourceStatus = "completed" | "empty" | "disabled" | "unsupported" | "failed";

export interface ResearchSourceRequest {
  brief: ResearchBrief;
  limit: number;
  signal: AbortSignal;
}

export interface ResearchSource {
  id: string;
  name: string;
  enabled: boolean;
  supportedRecordTypes: readonly ResearchRecordType[];
  /** null means country coverage is unknown, not worldwide. */
  supportedCountries: readonly string[] | null;
  allowedSourceHosts: readonly string[];
  coverageNote: string;
  maxResults?: number;
  timeoutMs?: number;
  search(request: ResearchSourceRequest): Promise<readonly unknown[]>;
  normalize(item: unknown, retrievedAt: string): unknown;
}

export interface ResearchSourceCoverage {
  sourceId: string;
  sourceName: string;
  status: ResearchSourceStatus;
  requestedTypes: ResearchRecordType[];
  supportedRecordTypes: ResearchRecordType[];
  unsupportedRecordTypes: ResearchRecordType[];
  supportedCountries: string[] | null;
  countryCoverage: "matched" | "partial" | "unknown" | "not_requested" | "not_covered";
  retrievedCount: number;
  acceptedCount: number;
  invalidCount: number;
  duplicatesRemoved: number;
  note: string;
}

export interface ResearchRunResult {
  records: ResearchRecord[];
  coverage: ResearchSourceCoverage[];
  duplicatesRemoved: number;
  invalidRecords: number;
  sourcesAttempted: number;
  sourcesSkipped: number;
  cancelled: boolean;
}

const MAX_SOURCES = 10;
const DEFAULT_SOURCE_LIMIT = 25;
const MAX_SOURCE_LIMIT = 100;
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_TIMEOUT_MS = 60_000;

/**
 * Run approved read-only sources sequentially. No connector is enabled here:
 * callers must explicitly pass sources whose owner opt-in has already been checked.
 */
export async function runResearch(
  brief: ResearchBrief,
  sources: readonly ResearchSource[],
  options: { signal?: AbortSignal; retrievedAt?: string } = {},
): Promise<ResearchRunResult> {
  if (sources.length > MAX_SOURCES) throw new Error(`At most ${MAX_SOURCES} research sources may run in one request.`);

  const retrievedAt = options.retrievedAt ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(retrievedAt))) throw new Error("retrievedAt must be a valid date.");
  const allRecords: ResearchRecord[] = [];
  const coverage: ResearchSourceCoverage[] = [];
  let invalidRecords = 0;
  let duplicatesRemoved = 0;
  let sourcesAttempted = 0;
  let sourcesSkipped = 0;
  let cancelled = false;

  for (const source of sources) {
    if (options.signal?.aborted) {
      cancelled = true;
      break;
    }

    const base = {
      sourceId: source.id,
      sourceName: source.name,
      requestedTypes: [...brief.recordTypes],
      supportedRecordTypes: brief.recordTypes.filter((type) => source.supportedRecordTypes.includes(type)),
      unsupportedRecordTypes: brief.recordTypes.filter((type) => !source.supportedRecordTypes.includes(type)),
      supportedCountries: source.supportedCountries ? [...source.supportedCountries] : null,
      retrievedCount: 0,
      acceptedCount: 0,
      invalidCount: 0,
      duplicatesRemoved: 0,
    };

    if (!source.enabled) {
      sourcesSkipped += 1;
      coverage.push({ ...base, status: "disabled", countryCoverage: "not_requested", note: "Source is disabled; no request was made." });
      continue;
    }

    if (!brief.recordTypes.some((type) => source.supportedRecordTypes.includes(type))) {
      sourcesSkipped += 1;
      coverage.push({ ...base, status: "unsupported", countryCoverage: "not_requested", note: "Source does not support the requested record types." });
      continue;
    }

    const countryCoverage = getCountryCoverage(brief.countries, source.supportedCountries);
    if (countryCoverage === "not_covered") {
      sourcesSkipped += 1;
      coverage.push({ ...base, status: "unsupported", countryCoverage, note: "Source does not declare coverage for the requested country filters; no request was made." });
      continue;
    }

    const sourceLimit = Math.min(
      brief.maxResults,
      Number.isInteger(source.maxResults) && source.maxResults! > 0
        ? Math.min(source.maxResults!, MAX_SOURCE_LIMIT)
        : DEFAULT_SOURCE_LIMIT,
    );
    const timeoutMs = Number.isInteger(source.timeoutMs) && source.timeoutMs! > 0
      ? Math.min(source.timeoutMs!, MAX_TIMEOUT_MS)
      : DEFAULT_TIMEOUT_MS;

    sourcesAttempted += 1;
    let rawItems: readonly unknown[];
    try {
      rawItems = await searchWithBounds(source, {
        brief,
        limit: sourceLimit,
        signal: options.signal,
      }, timeoutMs);
    } catch {
      if (options.signal?.aborted) {
        cancelled = true;
        break;
      }
      coverage.push({
        ...base,
        status: "failed",
        countryCoverage,
        note: "Source request failed or timed out. Other sources remain isolated and may continue.",
      });
      continue;
    }

    const sourceRecords: ResearchRecord[] = [];
    let sourceInvalid = 0;
    for (const item of rawItems.slice(0, sourceLimit)) {
      let mapped: unknown;
      try {
        mapped = source.normalize(item, retrievedAt);
      } catch {
        sourceInvalid += 1;
        continue;
      }
      const normalized = normalizeResearchRecord(mapped, {
        allowedSourceHosts: source.allowedSourceHosts,
        retrievedAt,
      });
      if (!normalized || !brief.recordTypes.includes(normalized.recordType)) {
        sourceInvalid += 1;
        continue;
      }
      if (brief.countries.length > 0 && (!normalized.country ||
          !brief.countries.some((country) => country.toLowerCase() === normalized.country!.toLowerCase()))) {
        sourceInvalid += 1;
        continue;
      }
      if (brief.regions.length > 0 && (!normalized.region ||
          !brief.regions.some((region) => region.toLowerCase() === normalized.region!.toLowerCase()))) {
        sourceInvalid += 1;
        continue;
      }
      if (brief.industries.length > 0 && (!normalized.industry ||
          !brief.industries.some((industry) => industry.toLowerCase() === normalized.industry!.toLowerCase()))) {
        sourceInvalid += 1;
        continue;
      }
      if (brief.publishedAfter && (!normalized.publishedAt ||
          Date.parse(normalized.publishedAt) < Date.parse(brief.publishedAfter))) {
        sourceInvalid += 1;
        continue;
      }
      if (brief.publishedBefore && (!normalized.publishedAt ||
          Date.parse(normalized.publishedAt) > Date.parse(brief.publishedBefore))) {
        sourceInvalid += 1;
        continue;
      }
      sourceRecords.push(normalized);
    }

    const deduplicated = deduplicateResearchRecords(sourceRecords);
    duplicatesRemoved += deduplicated.duplicatesRemoved;
    invalidRecords += sourceInvalid;
    allRecords.push(...deduplicated.records);

    coverage.push({
      ...base,
      status: deduplicated.records.length > 0 ? "completed" : "empty",
      countryCoverage,
      retrievedCount: Math.min(rawItems.length, sourceLimit),
      acceptedCount: deduplicated.records.length,
      invalidCount: sourceInvalid,
      duplicatesRemoved: deduplicated.duplicatesRemoved,
      note: source.coverageNote,
    });
  }

  const finalRecords = deduplicateResearchRecords(allRecords);
  duplicatesRemoved += finalRecords.duplicatesRemoved;
  const records = finalRecords.records.slice(0, brief.maxResults);

  return {
    records,
    coverage,
    duplicatesRemoved,
    invalidRecords,
    sourcesAttempted,
    sourcesSkipped,
    cancelled,
  };
}

function getCountryCoverage(
  requested: readonly string[],
  supported: readonly string[] | null,
): ResearchSourceCoverage["countryCoverage"] {
  if (requested.length === 0) return "not_requested";
  if (supported === null) return "unknown";
  const matched = requested.filter((country) => supported.some((item) => item.toLowerCase() === country.toLowerCase())).length;
  if (matched === 0) return "not_covered";
  return matched === requested.length ? "matched" : "partial";
}

async function searchWithBounds(
  source: ResearchSource,
  request: Omit<ResearchSourceRequest, "signal"> & { signal?: AbortSignal },
  timeoutMs: number,
): Promise<readonly unknown[]> {
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let rejectAbort: ((reason: Error) => void) | undefined;
  const aborted = new Promise<never>((_, reject) => { rejectAbort = reject; });
  const onAbort = () => {
    controller.abort();
    rejectAbort?.(new Error("Research cancelled."));
  };

  if (request.signal?.aborted) onAbort();
  else request.signal?.addEventListener("abort", onAbort, { once: true });

  const timedOut = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => {
      controller.abort();
      reject(new Error("Research source timed out."));
    }, timeoutMs);
  });

  try {
    const result = await Promise.race([
      source.search({ brief: request.brief, limit: request.limit, signal: controller.signal }),
      aborted,
      timedOut,
    ]);
    return Array.isArray(result) ? result : [];
  } finally {
    if (timeout) clearTimeout(timeout);
    request.signal?.removeEventListener("abort", onAbort);
  }
}
