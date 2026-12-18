import type { ResearchRecord } from "./types.js";
import { normalizeResearchRecord } from "./normalize.js";

const JOBICY_HOSTS = ["jobicy.com", "www.jobicy.com"] as const;

/** Map one already-normalized Jobicy listing into the common research schema. */
export function mapJobicyJobToResearchRecord(
  input: unknown,
  retrievedAt: string,
): ResearchRecord | null {
  if (!isRecord(input)) return null;
  if (typeof input.id !== "number" || !Number.isSafeInteger(input.id) || input.id <= 0) return null;

  const title = text(input.title);
  const url = text(input.url);
  const sourceName = text(input.source) || "Jobicy";
  if (!title || !url) return null;

  const company = text(input.company);
  const location = text(input.location);
  const industry = Array.isArray(input.industry)
    ? input.industry.filter((value): value is string => typeof value === "string").map((value) => value.trim()).filter(Boolean).slice(0, 10).join(", ")
    : "";
  const description = text(input.description) || text(input.excerpt);
  const evidence = [
    evidenceItem("title", title, url, retrievedAt),
    company ? evidenceItem("organization", company, url, retrievedAt) : null,
    location ? evidenceItem("location", location, url, retrievedAt) : null,
    industry ? evidenceItem("industry", industry, url, retrievedAt) : null,
    description ? evidenceItem("description", description, url, retrievedAt) : null,
    text(input.salary) ? evidenceItem("salary", text(input.salary), url, retrievedAt) : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  return normalizeResearchRecord({
    recordId: String(input.id),
    recordType: "job",
    title,
    organization: company || null,
    summary: description || null,
    country: null,
    region: location || null,
    remoteStatus: null,
    industry: industry || null,
    roleOrCategory: text(input.level) || null,
    publishedAt: input.publishedAt,
    retrievedAt,
    sourceId: "jobicy",
    sourceName,
    sourceUrl: url,
    attribution: "Job listings supplied by Jobicy. Open the original Jobicy listing URL for details and applications.",
    evidence,
    confidence: description ? "medium" : "low",
    limitations: ["Jobicy listing data is source-provided and may be incomplete or out of date.", "Location is preserved as supplied; country and remote eligibility are not inferred."],
  }, { allowedSourceHosts: JOBICY_HOSTS, retrievedAt });
}

function evidenceItem(field: string, excerpt: string, sourceUrl: string, observedAt: string) {
  return { field, excerpt, sourceUrl, observedAt };
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 2_000) : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
