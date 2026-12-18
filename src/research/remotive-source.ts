import type { ResearchSource } from "./engine.js";
import type { ResearchRecord } from "./types.js";

const ENDPOINT = "https://remotive.com/api/remote-jobs";
const MAX_RESPONSE_BYTES = 1_000_000;
const CACHE_TTL_MS = 5 * 60 * 1000;

export function createRemotiveResearchSource(
  fetcher: typeof fetch = fetch,
  options: { enabled?: boolean; env?: Readonly<Record<string, string | undefined>>; timeoutMs?: number } = {},
): ResearchSource {
  const env = options.env ?? process.env;
  const cache = new Map<string, { expiresAt: number; items: readonly unknown[] }>();
  return {
    id: "remotive",
    name: "Remotive",
    enabled: options.enabled === true && env.AUTOMATON_ENABLE_REMOTIVE === "1",
    supportedRecordTypes: ["job"],
    supportedCountries: null,
    allowedSourceHosts: ["remotive.com", "www.remotive.com"],
    coverageNote: "Remotive public API listings are delayed by up to 24 hours. Attribution and original listing links are required. Country eligibility must be checked on each listing.",
    maxResults: 25,
    timeoutMs: options.timeoutMs ?? 15_000,
    search: async ({ brief, limit, signal }) => {
      const keyword = brief.keywords[0] ?? brief.topic;
      const boundedLimit = Math.min(limit, 25);
      const cacheKey = keyword.toLowerCase() + ":" + boundedLimit;
      const cached = cache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) return cached.items;
      const url = new URL(ENDPOINT);
      url.searchParams.set("search", keyword);
      url.searchParams.set("limit", String(boundedLimit));
      const response = await fetcher(url, {
        method: "GET",
        headers: { Accept: "application/json", "User-Agent": "DigiCoda-Automaton/0.1 (read-only opportunity research)" },
        signal,
      });
      const length = Number(response.headers.get("content-length") ?? 0);
      if (length > MAX_RESPONSE_BYTES) throw new Error("Remotive response exceeded the 1 MB safety limit.");
      const body = await response.text();
      if (body.length > MAX_RESPONSE_BYTES) throw new Error("Remotive response exceeded the 1 MB safety limit.");
      if (!response.ok) throw new Error("Remotive returned HTTP " + response.status + ".");
      const payload: unknown = JSON.parse(body);
      if (!isRecord(payload) || !Array.isArray(payload.jobs)) throw new Error("Remotive response did not contain a jobs array.");
      const items = payload.jobs.slice(0, boundedLimit);
      cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, items });
      return items;
    },
    normalize: (item, retrievedAt) => mapRemotiveJob(item, retrievedAt),
  };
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
