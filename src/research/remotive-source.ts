import type { ResearchSource } from "./engine.js";
import type { ResearchRecord } from "./types.js";
import { createHash } from "node:crypto";

const ENDPOINT = "https://remotive.com/api/remote-jobs";
const MAX_RESPONSE_BYTES = 1_000_000;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_REQUESTS_PER_UTC_DAY = 4;
const MIN_REQUEST_INTERVAL_MS = 30_000;
let quotaReservationQueue: Promise<void> = Promise.resolve();

export function createRemotiveResearchSource(
  fetcher: typeof fetch = fetch,
  options: { enabled?: boolean; env?: Readonly<Record<string, string | undefined>>; timeoutMs?: number; quotaStore?: { get(key: string): string | undefined; set(key: string, value: string): void } } = {},
): ResearchSource {
  const env = options.env ?? process.env;
  const cache = new Map<string, { expiresAt: number; items: readonly unknown[] }>();
  let requestDay = new Date().toISOString().slice(0, 10);
  let requestsToday = 0;
  let lastRequestAt = 0;
  return {
    id: "remotive",
    name: "Remotive",
    enabled: options.enabled === true && env.AUTOMATON_ENABLE_REMOTIVE === "1",
    supportedRecordTypes: ["job"],
    supportedCountries: null,
    allowedSourceHosts: ["remotive.com", "www.remotive.com"],
    coverageNote: "Remotive public API listings are delayed by up to 24 hours. The provider advises a maximum of four requests per day and blocks excessive requests; Automaton enforces that ceiling, 30-second spacing, a six-hour cache, attribution and original listing links.",
    maxResults: 25,
    timeoutMs: options.timeoutMs ?? 45_000,
    search: async ({ brief, limit, signal }) => {
      const keyword = brief.keywords[0] ?? brief.topic;
      const boundedLimit = Math.min(limit, 25);
      const cacheKey = keyword.toLowerCase() + ":" + boundedLimit;
      const cached = cache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) return cached.items;
      const persistedKey = "research:remotive:cache:" + createHash("sha256").update(cacheKey).digest("hex");
      const persisted = options.quotaStore?.get(persistedKey);
      if (persisted && Buffer.byteLength(persisted, "utf8") <= 200_000) {
        try {
          const entry = JSON.parse(persisted) as { expiresAt?: number; items?: unknown[] };
          if (typeof entry.expiresAt === "number" && entry.expiresAt > Date.now() && Array.isArray(entry.items)) {
            cache.set(cacheKey, { expiresAt: entry.expiresAt, items: entry.items });
            return entry.items.slice(0, boundedLimit);
          }
        } catch { /* Ignore malformed cache and refresh from source. */ }
      }
      const today = new Date().toISOString().slice(0, 10);
      if (today !== requestDay) {
        requestDay = today;
        requestsToday = 0;
      }
      const quotaKey = "research:remotive:requests:" + today;
      const url = new URL(ENDPOINT);
      url.searchParams.set("search", keyword);
      url.searchParams.set("limit", String(boundedLimit));
      requestsToday = await reserveDailyQuota(options.quotaStore, quotaKey, requestsToday, lastRequestAt);
      lastRequestAt = Date.now();
      const response = await fetcher(url, {
        method: "GET",
        headers: { Accept: "application/json", "User-Agent": "DigiCoda-Automaton/0.1 (read-only opportunity research)" },
        signal,
      });
      const length = Number(response.headers.get("content-length") ?? 0);
      if (length > MAX_RESPONSE_BYTES) throw new Error("Remotive response exceeded the 1 MB safety limit.");
      const body = await readBoundedBody(response, MAX_RESPONSE_BYTES);
      if (!response.ok) throw new Error("Remotive returned HTTP " + response.status + ".");
      const payload: unknown = JSON.parse(body);
      if (!isRecord(payload) || !Array.isArray(payload.jobs)) throw new Error("Remotive response did not contain a jobs array.");
      const items = payload.jobs.slice(0, boundedLimit);
      const expiresAt = Date.now() + CACHE_TTL_MS;
      cache.set(cacheKey, { expiresAt, items });
      const serializedCache = JSON.stringify({ expiresAt, items });
      if (Buffer.byteLength(serializedCache, "utf8") <= 200_000) options.quotaStore?.set(persistedKey, serializedCache);
      return items;
    },
    normalize: (item, retrievedAt) => mapRemotiveJob(item, retrievedAt),
  };
}

async function readBoundedBody(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    const body = await response.text();
    if (Buffer.byteLength(body, "utf8") > maxBytes) throw new Error("Remotive response exceeded the 1 MB safety limit.");
    return body;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error("Remotive response exceeded the 1 MB safety limit.");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(merged);
}

function mapRemotiveJob(item: unknown, retrievedAt: string): ResearchRecord | null {
  if (!isRecord(item) || (typeof item.id !== "number" && typeof item.id !== "string")) return null;
  const title = text(item.title, 200);
  const sourceUrl = safeRemotiveUrl(item.url);
  if (!title || !sourceUrl) return null;
  const company = text(item.company_name, 140);
  const location = text(item.candidate_required_location, 160);
  const description = text(item.description, 1_800);
  const category = text(item.category, 120);
  const publishedAt = text(item.publication_date, 50);
  const salary = text(item.salary, 120);
  const jobType = text(item.job_type, 80);
  const evidence = [
    { field: "title", sourceUrl, excerpt: title, observedAt: retrievedAt },
    ...(company ? [{ field: "organization", sourceUrl, excerpt: company, observedAt: retrievedAt }] : []),
    ...(location ? [{ field: "candidate_required_location", sourceUrl, excerpt: location, observedAt: retrievedAt }] : []),
    ...(salary ? [{ field: "salary", sourceUrl, excerpt: salary, observedAt: retrievedAt }] : []),
  ];
  return {
    recordId: String(item.id).slice(0, 160),
    recordType: "job",
    title,
    organization: company || null,
    summary: [description, jobType ? "Employment: " + jobType : "", salary ? "Salary: " + salary : ""].filter(Boolean).join(" ").slice(0, 2_000) || null,
    country: location.toLowerCase().includes("pakistan") ? "Pakistan" : null,
    region: location || null,
    remoteStatus: "remote",
    industry: category || null,
    roleOrCategory: jobType || category || null,
    publishedAt: publishedAt || null,
    updatedAt: null,
    retrievedAt,
    sourceId: "remotive",
    sourceName: "Remotive",
    sourceUrl,
    attribution: "Source: Remotive. Listings may be delayed by up to 24 hours; open the original Remotive listing for details and application.",
    evidence,
    confidence: description ? "medium" : "low",
    limitations: [
      "Remotive public API data may be delayed by up to 24 hours.",
      "Candidate location requirements are source-provided; verify Pakistan eligibility and payment terms on the original listing.",
      "Do not repost these listings to third-party job boards; preserve Remotive attribution and original links.",
    ],
  };
}

function safeRemotiveUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" && ["remotive.com", "www.remotive.com"].includes(url.hostname) && !url.username && !url.password
      ? url.toString()
      : "";
  } catch { return ""; }
}

function text(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/<\s*(script|style)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ").trim().slice(0, max);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function reserveDailyQuota(
  store: { get(key: string): string | undefined; set(key: string, value: string): void } | undefined,
  key: string,
  localCount: number,
  localLastRequestAt: number,
): Promise<number> {
  if (!store) {
    if (localCount >= MAX_REQUESTS_PER_UTC_DAY) {
      throw new Error("Remotive daily public API request ceiling reached (4/day); use cached results or try tomorrow.");
    }
    const waitMs = Math.max(0, MIN_REQUEST_INTERVAL_MS - (Date.now() - localLastRequestAt));
    if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
    return localCount + 1;
  }
  let release!: () => void;
  const previous = quotaReservationQueue;
  quotaReservationQueue = new Promise<void>((resolve) => { release = resolve; });
  await previous;
  try {
    const stored = Number(store.get(key) ?? 0);
    const count = Number.isFinite(stored) && stored >= 0 ? Math.floor(stored) : 0;
    if (count >= MAX_REQUESTS_PER_UTC_DAY) {
      throw new Error("Remotive daily public API request ceiling reached (4/day); use cached results or try tomorrow.");
    }
    const lastRequestAt = Number(store.get("research:remotive:last-request-at") ?? 0);
    const safeLastRequestAt = Number.isFinite(lastRequestAt) && lastRequestAt > 0 ? lastRequestAt : 0;
    const waitMs = Math.max(0, MIN_REQUEST_INTERVAL_MS - (Date.now() - safeLastRequestAt));
    if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
    const next = count + 1;
    store.set(key, String(next));
    store.set("research:remotive:last-request-at", String(Date.now()));
    return next;
  } finally {
    release();
  }
}
