import type { ResearchSource } from "./engine.js";
import type { ResearchRecord } from "./types.js";

const ENDPOINT = "https://api.github.com/search/issues";
const MAX_RESPONSE_BYTES = 1_000_000;
const CACHE_TTL_MS = 60 * 1000;
const MIN_REQUEST_INTERVAL_MS = 6_000;

export function createGitHubStarterIssueSource(
  fetcher: typeof fetch = fetch,
  options: { enabled?: boolean; env?: Readonly<Record<string, string | undefined>>; timeoutMs?: number } = {},
): ResearchSource {
  const env = options.env ?? process.env;
  const cache = new Map<string, { expiresAt: number; items: readonly unknown[] }>();
  let lastRequestAt = 0;
  return {
    id: "github-starter-issues",
    name: "GitHub Open Source Issues",
    enabled: options.enabled === true && env.AUTOMATON_ENABLE_GITHUB_ISSUES === "1",
    supportedRecordTypes: ["resource"],
    supportedCountries: null,
    allowedSourceHosts: ["github.com"],
    coverageNote: "Finds public open issues labelled good first issue or help wanted. These are skill-building/portfolio opportunities, not paid jobs unless an issue separately documents a verified reward.",
    maxResults: 20,
    timeoutMs: options.timeoutMs ?? 15_000,
    search: async ({ brief, limit, signal }) => {
      const keyword = brief.keywords[0] ?? brief.topic;
      const boundedLimit = Math.min(limit, 20);
      const cacheKey = keyword.toLowerCase() + ":" + boundedLimit;
      const cached = cache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) return cached.items;
      const waitMs = Math.max(0, MIN_REQUEST_INTERVAL_MS - (Date.now() - lastRequestAt));
      if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
      const url = new URL(ENDPOINT);
      url.searchParams.set("q", 'is:issue is:open (label:"good first issue" OR label:"help wanted" OR bounty) ' + keyword);
      url.searchParams.set("sort", "updated");
      url.searchParams.set("order", "desc");
      url.searchParams.set("per_page", String(boundedLimit));
      lastRequestAt = Date.now();
      const response = await fetcher(url, {
        method: "GET",
        headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "DigiCoda-Automaton" },
        signal,
      });
      const length = Number(response.headers.get("content-length") ?? 0);
      if (length > MAX_RESPONSE_BYTES) throw new Error("GitHub search response exceeded the 1 MB safety limit.");
      const body = await response.text();
      if (body.length > MAX_RESPONSE_BYTES) throw new Error("GitHub search response exceeded the 1 MB safety limit.");
      if (response.status === 403 || response.status === 429) throw new Error("GitHub search rate limit reached; wait before retrying.");
      if (!response.ok) throw new Error("GitHub search returned HTTP " + response.status + ".");
      const payload: unknown = JSON.parse(body);
      if (!isRecord(payload) || !Array.isArray(payload.items)) throw new Error("GitHub search response did not contain an items array.");
      const items = payload.items.slice(0, boundedLimit).filter((item) => isRecord(item) && !("pull_request" in item));
      cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, items });
      return items;
    },
    normalize: (item, retrievedAt) => mapGitHubIssue(item, retrievedAt),
  };
}

function mapGitHubIssue(item: unknown, retrievedAt: string): ResearchRecord | null {
  if (!isRecord(item) || typeof item.id !== "number" || !Number.isSafeInteger(item.id)) return null;
  const sourceUrl = safeGitHubUrl(item.html_url);
  const title = text(item.title, 200);
  if (!sourceUrl || !title) return null;
  const repository = typeof item.repository_url === "string" ? item.repository_url.split("/").slice(-2).join("/") : "";
  const labels = Array.isArray(item.labels) ? item.labels.flatMap((label) => isRecord(label) && typeof label.name === "string" ? [label.name] : []).slice(0, 12) : [];
  const body = text(item.body, 1_500);\n  const possibleBounty = /(?:bounty|reward|prize)[\\s\\S]{0,120}(?:\\$|\\bUSD\\s?\\d)|(?:\\$|\\bUSD\\s?\\d)[\\s\\S]{0,120}(?:bounty|reward|prize)/i.test(title + " " + body);
  const createdAt = text(item.created_at, 50);
  const updatedAt = text(item.updated_at, 50);
  return {
    recordId: String(item.id),
    recordType: "resource",
    title,
    organization: repository || null,
    summary: body || null,
    country: null,
    region: null,
    remoteStatus: "online contribution",
    industry: "Open source software",
    roleOrCategory: possibleBounty ? "possible bounty/reward mentioned; unverified" : labels.join(", ") || "good first issue / help wanted",
    publishedAt: createdAt || null,
    updatedAt: updatedAt || null,
    retrievedAt,
    sourceId: "github-starter-issues",
    sourceName: "GitHub Open Source Issues",
    sourceUrl,
    attribution: "Source: GitHub public issue. Review the repository contribution guide and issue discussion before contributing.",
    evidence: [{ field: "issue", sourceUrl, excerpt: title, observedAt: retrievedAt }, ...(labels.length ? [{ field: "labels", sourceUrl, excerpt: labels.join(", "), observedAt: retrievedAt }] : [])],
    confidence: "medium",
    limitations: [
      possibleBounty ? "A possible reward/bounty phrase was detected but is unverified; inspect the original sponsor terms and payout conditions." : "This is an open-source contribution lead, not a paid job or guaranteed bounty.",
      "Check whether the issue is still available and read the repository contribution/security policy before starting.",
      "Never assume a bounty exists unless the repository owner explicitly documents its terms and reward.",
    ],
  };
}

function safeGitHubUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "github.com" && !url.username && !url.password ? url.toString() : "";
  } catch { return ""; }
}

function text(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
