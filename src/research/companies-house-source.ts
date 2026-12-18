import type { ResearchSource } from "./engine.js";
import { createHash } from "node:crypto";

/**
 * Companies House is a UK-only legal-entity discovery source.
 * It deliberately stores organization-level facts only; officer/person records,
 * emails, phone numbers and personal contact harvesting are out of scope.
 */
const API_BASE = "https://api.company-information.service.gov.uk";
const MAX_RESPONSE_BYTES = 1_000_000;
const MAX_ITEMS = 25;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MIN_INTERVAL_MS = 1_000;
export function createCompaniesHouseResearchSource(
  fetcher: typeof fetch = fetch,
  options: {
    enabled?: boolean;
    env?: Readonly<Record<string, string | undefined>>;
    now?: () => number;
    quotaStore?: { get(key: string): string | undefined; set(key: string, value: string): void };
  } = {},
): ResearchSource {
  const env = options.env ?? process.env;
  const apiKey = env.COMPANIES_HOUSE_API_KEY?.trim() ?? "";
  const lastRequestKey = "research:quota:companies-house:last-request-at";
  let lastRequestAt = Math.max(0, Number(options.quotaStore?.get(lastRequestKey) ?? 0) || 0);
  const cache = new Map<string, { expiresAt: number; items: unknown[] }>();
  const enabled = options.enabled === true &&
    env.AUTOMATON_ENABLE_COMPANIES_HOUSE === "1" &&
    apiKey.length >= 8;

  return {
    id: "companies-house",
    name: "UK Companies House",
    enabled,
    supportedRecordTypes: ["company"],
    supportedCountries: ["United Kingdom"],
    allowedSourceHosts: ["api.company-information.service.gov.uk", "find-and-update.company-information.service.gov.uk"],
    coverageNote: "UK legal-entity register only. Results establish registered-company facts, not website quality, budget, purchasing intent or a willingness to hire.",
    maxResults: MAX_ITEMS,
    timeoutMs: 20_000,
    search: async ({ brief, limit, signal }) => {
      if (!enabled) return [];
      const query = (brief.keywords[0] || brief.topic).trim().slice(0, 100);
      const cacheKey = query.toLowerCase() + ":" + Math.min(limit, MAX_ITEMS);
      const now = (options.now ?? Date.now)();
      const cached = cache.get(cacheKey);
      if (cached && cached.expiresAt > now) return cached.items.slice(0, Math.min(limit, MAX_ITEMS));
      const persistedKey = "research:cache:companies-house:" + createHash("sha256").update(cacheKey).digest("hex");
      const persisted = options.quotaStore?.get(persistedKey);
      if (persisted && Buffer.byteLength(persisted, "utf8") <= 200_000) {
        try {
          const entry = JSON.parse(persisted) as { expiresAt?: number; items?: unknown[] };
          if (typeof entry.expiresAt === "number" && entry.expiresAt > now && Array.isArray(entry.items)) {
            cache.set(cacheKey, { expiresAt: entry.expiresAt, items: entry.items });
            return entry.items.slice(0, Math.min(limit, MAX_ITEMS));
          }
        } catch { /* Ignore malformed cache and refresh from source. */ }
      }

      const waitMs = Math.max(0, MIN_INTERVAL_MS - (now - lastRequestAt));
      if (waitMs > 0) await delay(waitMs, signal);
      if (signal.aborted) throw new Error("Companies House request cancelled.");

      const url = new URL("/search/companies", API_BASE);
      url.searchParams.set("q", query);
      url.searchParams.set("items_per_page", String(Math.min(MAX_ITEMS, limit)));
      lastRequestAt = (options.now ?? Date.now)();
      options.quotaStore?.set(lastRequestKey, String(lastRequestAt));
      const response = await fetcher(url, {
        method: "GET",
        headers: {
          Authorization: `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`,
          Accept: "application/json",
          "User-Agent": "DigiCoda-Automaton/0.1 (read-only company research)",
        },
        signal,
      });
      if (!response.ok) {
        if (response.status === 429) throw new Error("Companies House rate limit reached; retry later.");
        throw new Error(`Companies House request failed with HTTP ${response.status}.`);
      }
      const declaredLength = Number(response.headers.get("content-length") ?? 0);
      if (declaredLength > MAX_RESPONSE_BYTES) throw new Error("Companies House response exceeded the size limit.");
      const body = await readBoundedBody(response, MAX_RESPONSE_BYTES);
      let parsed: unknown;
      try { parsed = JSON.parse(body); } catch { throw new Error("Companies House returned invalid JSON."); }
      if (!isRecord(parsed) || !Array.isArray(parsed.items)) throw new Error("Companies House returned an unexpected response.");
      const items = parsed.items.filter((item) => isRecord(item) && item.company_status === "active").slice(0, Math.min(limit, MAX_ITEMS));
      const expiresAt = (options.now ?? Date.now)() + CACHE_TTL_MS;
      cache.set(cacheKey, { expiresAt, items });
      const serializedCache = JSON.stringify({ expiresAt, items });
      if (Buffer.byteLength(serializedCache, "utf8") <= 200_000) options.quotaStore?.set(persistedKey, serializedCache);
      return items;
    },
    normalize: (item, retrievedAt) => mapCompany(item, retrievedAt),
  };
}

function mapCompany(item: unknown, retrievedAt: string): unknown {
  if (!isRecord(item)) return null;
  const name = clean(item.title, 180);
  const number = clean(item.company_number, 16);
  if (!name || !number || !/^[A-Z0-9]{6,10}$/i.test(number)) return null;
  const status = clean(item.company_status, 40);
  const companyType = clean(item.company_type, 60);
  const created = validDate(item.date_of_creation);
  const address = isRecord(item.address) ? item.address : {};
  const locality = clean(address.locality, 100);
  const region = clean(address.region, 100);
  const country = "United Kingdom";
  const addressSummary = [locality, region].filter(Boolean).join(", ") || null;
  const sourceUrl = `https://find-and-update.company-information.service.gov.uk/company/${encodeURIComponent(number)}`;
  const facts = [
    status ? `Registered status: ${status}.` : "",
    companyType ? `Entity type: ${companyType}.` : "",
    created ? `Incorporated: ${created}.` : "",
    addressSummary ? `Registered office area: ${addressSummary}.` : "",
  ].filter(Boolean).join(" ");
  return {
    recordId: `companies-house:${number}`,
    recordType: "company",
    title: name,
    organization: name,
    summary: facts || "Registered legal entity in the United Kingdom.",
    country,
    region: addressSummary,
    remoteStatus: null,
    industry: null,
    roleOrCategory: companyType,
    publishedAt: null,
    updatedAt: null,
    retrievedAt,
    sourceId: "companies-house",
    sourceName: "UK Companies House",
    sourceUrl,
    attribution: "Source: UK Companies House public register. Verify current status and details on the official register.",
    evidence: [{
      field: "company_register_entry",
      sourceUrl,
      excerpt: facts.slice(0, 500) || name,
      observedAt: retrievedAt,
    }],
    confidence: "high",
    limitations: [
      "This confirms a registered legal entity only; it does not prove the company is trading, has a website, needs services, has budget or intends to buy.",
      "UK-only coverage. No personal officer data, email addresses, phone numbers or personal contact details are collected.",
      "Use this as a research lead for manual organization-level review, not an outreach instruction.",
    ],
  };
}

async function readBoundedBody(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    const body = await response.text();
    if (Buffer.byteLength(body, "utf8") > maxBytes) throw new Error("Companies House response exceeded the size limit.");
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
        throw new Error("Companies House response exceeded the size limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(merged);
}

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function validDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new Error("Companies House request cancelled."));
    let timer: ReturnType<typeof setTimeout>;
    const onAbort = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      reject(new Error("Companies House request cancelled."));
    };
    timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
