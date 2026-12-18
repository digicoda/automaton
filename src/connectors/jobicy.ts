import type { AutomatonTool } from "../types.js";
import { isTaskConnectorAllowed, JOBICY_CONNECTOR_MANIFEST } from "./policy.js";

const JOBICY_ENDPOINT = "https://jobicy.com/api/jobs";
const JOBICY_SOURCE = "Jobicy";
const JOBICY_DOCS = "https://jobicy.com/jobs-rss-feed";
const CACHE_TTL_MS = 5 * 60 * 1000;
const MIN_REQUEST_INTERVAL_MS = 1_000;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_RESPONSE_BYTES = 1_500_000;
const MAX_RESULTS = 25;

export interface JobicyJob {
  id: number;
  title: string;
  company: string;
  location: string;
  level: string;
  type: string[];
  industry: string[];
  publishedAt: string;
  expiresAt: string | null;
  salary: string | null;
  excerpt: string;
  description: string;
  url: string;
  source: typeof JOBICY_SOURCE;
}

interface JobicyApiJob {
  id?: unknown;
  jobTitle?: unknown;
  companyName?: unknown;
  jobGeo?: unknown;
  jobLevel?: unknown;
  jobType?: unknown;
  jobIndustry?: unknown;
  pubDate?: unknown;
  expiryDate?: unknown;
  salaryMin?: unknown;
  salaryMax?: unknown;
  salaryCurrency?: unknown;
  salaryPeriod?: unknown;
  jobExcerpt?: unknown;
  jobDescription?: unknown;
  url?: unknown;
}

interface JobicyApiResponse {
  success?: unknown;
  error?: unknown;
  jobs?: unknown;
  nextCursor?: unknown;
  hasMore?: unknown;
  lastUpdate?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
    .trim()
    .slice(0, maxLength);
}

function safeListingUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !["jobicy.com", "www.jobicy.com"].includes(url.hostname) || url.username || url.password || (url.port && url.port !== "443")) return "";
    return url.toString();
  } catch {
    return "";
  }
}

function normalizeJob(job: JobicyApiJob): JobicyJob | null {
  const id = typeof job.id === "number" && Number.isSafeInteger(job.id) && job.id > 0
    ? job.id
    : null;
  const title = cleanText(job.jobTitle, 180);
  const url = safeListingUrl(job.url);
  if (!id || !title || !url) return null;

  const types = Array.isArray(job.jobType)
    ? job.jobType.filter((item): item is string => typeof item === "string").map((item) => cleanText(item, 40)).filter(Boolean).slice(0, 5)
    : [];
  const salaryMin = typeof job.salaryMin === "number" ? job.salaryMin : null;
  const salaryMax = typeof job.salaryMax === "number" ? job.salaryMax : null;
  const currency = cleanText(job.salaryCurrency, 8);
  const period = cleanText(job.salaryPeriod, 24);
  const salary = salaryMin !== null || salaryMax !== null
    ? [salaryMin, salaryMax].filter((value) => value !== null).join("–") + (currency ? ` ${currency}` : "") + (period ? ` / ${period}` : "")
    : null;

  return {
    id,
    title,
    company: cleanText(job.companyName, 120) || "Not specified",
    location: cleanText(job.jobGeo, 120) || "Not specified",
    level: cleanText(job.jobLevel, 40) || "Not specified",
    type: types,
    industry: Array.isArray(job.jobIndustry)
      ? job.jobIndustry.filter((item): item is string => typeof item === "string").map((item) => cleanText(item, 80)).filter(Boolean).slice(0, 10)
      : [],
    publishedAt: cleanText(job.pubDate, 40),
    expiresAt: typeof job.expiryDate === "string" ? cleanText(job.expiryDate, 40) : null,
    salary,
    excerpt: cleanText(job.jobExcerpt, 500),
    description: cleanText(job.jobDescription, 2_000),
    url,
    source: JOBICY_SOURCE,
  };
}

function validateOptions(input: Record<string, unknown>): URL {
  const options: Record<string, string> = {};
  if (input.jobId !== undefined) {
    if (typeof input.jobId !== "number" || !Number.isSafeInteger(input.jobId) || input.jobId <= 0) {
      throw new Error("jobId must be a positive integer.");
    }
    const conflicting = ["keyword", "geo", "industry", "level", "type", "count", "cursor", "order", "employer"];
    if (conflicting.some((key) => input[key] !== undefined)) {
      throw new Error("jobId cannot be combined with feed filters, count, cursor, or order.");
    }
    const single = new URL(JOBICY_ENDPOINT);
    single.searchParams.set("jobId", String(input.jobId));
    return single;
  }
  if (input.keyword !== undefined) {
    if (typeof input.keyword !== "string" || input.keyword.trim().length < 2 || input.keyword.trim().length > 140) {
      throw new Error("keyword must contain 2–140 characters.");
    }
    options.tag = input.keyword.trim();
  }
  for (const key of ["geo", "industry"] as const) {
    const value = input[key];
    if (value !== undefined) {
      if (typeof value !== "string" || value.length > 100 || !/^[a-z0-9,-]+$/i.test(value)) {
        throw new Error(`${key} must be a valid provider slug (letters, numbers, commas or hyphens).`);
      }
      options[key] = value.toLowerCase();
    }
  }
  if (input.level !== undefined) {
    const levels = ["director", "entry-level", "junior", "midweight", "senior"];
    if (typeof input.level !== "string" || !levels.includes(input.level)) throw new Error("Unsupported experience level.");
    options.level = input.level;
  }
  if (input.type !== undefined) {
    const types = ["contract", "full-time", "internship", "part-time"];
    if (typeof input.type !== "string" || !types.includes(input.type)) throw new Error("Unsupported employment type.");
    options.type = input.type;
  }
  if (input.employer !== undefined) {
    if (typeof input.employer !== "string" || input.employer.length > 100 || !/^[a-z0-9-]+$/i.test(input.employer)) {
      throw new Error("employer must be a valid company slug returned by Jobicy.");
    }
    options.employer = input.employer.toLowerCase();
  }
  if (input.order !== undefined) {
    const orders = ["newest", "match", "title-az", "title-za"];
    if (typeof input.order !== "string" || !orders.includes(input.order)) throw new Error("Unsupported sort order.");
    if (input.order === "match" && !options.tag) throw new Error('order="match" requires a keyword.');
    options.order = input.order;
  }
  const count = input.count === undefined ? 10 : input.count;
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > MAX_RESULTS) {
    throw new Error(`count must be an integer between 1 and ${MAX_RESULTS}.`);
  }
  options.count = String(count);
  if (input.cursor !== undefined) {
    if (typeof input.cursor !== "string" || input.cursor.length < 1 || input.cursor.length > 8_192) {
      throw new Error("cursor must be a non-empty opaque token of at most 8192 characters.");
    }
    options.cursor = input.cursor;
  }
  const url = new URL(JOBICY_ENDPOINT);
  for (const [key, value] of Object.entries(options)) url.searchParams.set(key, value);
  return url;
}

export function createJobicySearchTool(
  fetcher: typeof fetch = fetch,
  enabled: () => boolean = () => isTaskConnectorAllowed(JOBICY_CONNECTOR_MANIFEST),
): AutomatonTool {
  const cache = new Map<string, { expiresAt: number; result: string }>();
  let lastRequestAt = 0;
  let requestQueue: Promise<void> = Promise.resolve();
  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  const withRequestSlot = async <T>(operation: () => Promise<T>): Promise<T> => {
    let release!: () => void;
    const previous = requestQueue;
    requestQueue = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    try {
      const waitMs = Math.max(0, MIN_REQUEST_INTERVAL_MS - (Date.now() - lastRequestAt));
      if (waitMs > 0) await sleep(waitMs);
      lastRequestAt = Date.now();
      return await operation();
    } finally {
      release();
    }
  };

  return {
    name: "job_search",
    description: "Search current public remote job listings from Jobicy. Free public endpoint, no API key, no paid ATS links. Keep Jobicy attribution and source URLs. Use keyword, geo, industry, level, type, employer, count, cursor, or jobId.",
    category: "research",
    riskLevel: "safe",
    parameters: {
      type: "object",
      properties: {
        keyword: { type: "string", description: "Search phrase or comma-separated keywords (2–140 characters)." },
        geo: { type: "string", description: "Jobicy location slug, e.g. usa, europe, apac." },
        industry: { type: "string", description: "Jobicy category slug, e.g. engineering, marketing, data-science." },
        level: { type: "string", enum: ["director", "entry-level", "junior", "midweight", "senior"] },
        type: { type: "string", enum: ["contract", "full-time", "internship", "part-time"] },
        count: { type: "integer", minimum: 1, maximum: MAX_RESULTS, description: "Maximum results; default 10." },
        cursor: { type: "string", description: "Opaque nextCursor from a previous response." },
        employer: { type: "string", description: "Canonical company slug returned by Jobicy." },
        jobId: { type: "integer", minimum: 1, description: "Retrieve one full active listing by ID instead of searching." },
        order: { type: "string", enum: ["newest", "match", "title-az", "title-za"] },
      },
      additionalProperties: false,
    },
    execute: async (args) => {
      if (!enabled()) {
        return "Jobicy public job search is disabled. To enable this free read-only connector, set AUTOMATON_ENABLE_JOBICY=1 in the current process environment and restart Automaton. No API key is required; no paid endpoint is used.";
      }
      try {
        const url = validateOptions(args);
        const cacheKey = url.toString();
        const cached = cache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) return cached.result;

        const { response, body } = await withRequestSlot(async () => {
          for (let attempt = 0; attempt < 3; attempt++) {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
            let currentResponse: Response;
            let currentBody: string;
            try {
              // Public access only: never attach an API key or Authorization header.
              currentResponse = await fetcher(url, {
                method: "GET",
                headers: { Accept: "application/json" },
                signal: controller.signal,
              });
              const contentLength = Number(currentResponse.headers.get("content-length") || 0);
              if (contentLength > MAX_RESPONSE_BYTES) {
                await currentResponse.body?.cancel().catch(() => undefined);
                throw new Error("Jobicy response exceeded the 1.5 MB safety limit.");
              }
              currentBody = await currentResponse.text();
            } finally {
              clearTimeout(timeout);
            }
            if (currentBody.length > MAX_RESPONSE_BYTES) {
              throw new Error("Jobicy response exceeded the 1.5 MB safety limit.");
            }
            if (currentResponse.status !== 429 || attempt === 2) {
              return { response: currentResponse, body: currentBody };
            }
            const retryHeader = currentResponse.headers.get("retry-after");
            const retrySeconds = retryHeader ? Number(retryHeader) : Number.NaN;
            const retryDate = retryHeader && !Number.isFinite(retrySeconds) ? Date.parse(retryHeader) : Number.NaN;
            const retryMs = Number.isFinite(retrySeconds)
              ? Math.max(1_000, retrySeconds * 1_000)
              : Number.isFinite(retryDate)
                ? Math.max(1_000, retryDate - Date.now())
                : 1_000;
            if (retryMs > 30_000) {
              throw new Error(`Jobicy rate limit reached. Retry after approximately ${Math.ceil(retryMs / 1_000)} seconds.`);
            }
            await sleep(retryMs);
          }
          throw new Error("Jobicy rate limit reached after retries.");
        });

        if (!response.ok) {
          const retryAfter = response.headers.get("retry-after");
          throw new Error(`Jobicy returned HTTP ${response.status}.${retryAfter ? ` Retry after ${retryAfter} seconds.` : ""}`);
        }
        const contentType = response.headers.get("content-type") || "";
        if (contentType && !/json/i.test(contentType)) {
          throw new Error("Jobicy returned a non-JSON response.");
        }

        let payload: unknown;
        try {
          payload = JSON.parse(body);
        } catch {
          throw new Error("Jobicy returned invalid JSON.");
        }
        if (!isRecord(payload)) throw new Error("Jobicy returned an unexpected response format.");
        const data = payload as JobicyApiResponse;
        if (data.success === false) throw new Error(cleanText(data.error, 300) || "Jobicy reported an unsuccessful request.");
        if (!Array.isArray(data.jobs)) throw new Error("Jobicy response did not contain a jobs array.");

        const jobs = data.jobs.slice(0, MAX_RESULTS).filter(isRecord)
          .map((job) => normalizeJob(job as JobicyApiJob))
          .filter((job): job is JobicyJob => job !== null);
        const nextCursor = typeof data.nextCursor === "string" && data.nextCursor.length <= 8_192
          ? data.nextCursor
          : null;
        const result = JSON.stringify({
          source: JOBICY_SOURCE,
          sourceUrl: JOBICY_DOCS,
          attribution: "Job listings supplied by Jobicy. Open the original Jobicy listing URL for details and applications.",
          pricing: "Free public API; no authentication key or paid ATS links are used.",
          resultCount: jobs.length,
          nextCursor,
          hasMore: typeof data.hasMore === "boolean" ? data.hasMore : Boolean(nextCursor),
          lastUpdate: cleanText(data.lastUpdate, 40),
          jobs,
        }, null, 2);
        cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, result });
        return result;
      } catch (error) {
        return `Jobicy job search failed safely: ${error instanceof Error ? error.message : "Unknown connector error"}. No paid provider was contacted.`;
      }
    },
  };
}
