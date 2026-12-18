import type { ResearchRecordType } from "./types.js";

export interface ResearchBrief {
  topic: string;
  countries: string[];
  regions: string[];
  industries: string[];
  keywords: string[];
  recordTypes: ResearchRecordType[];
  publishedAfter: string | null;
  publishedBefore: string | null;
  language: string | null;
  maxResults: number;
}

export type ResearchBriefResult =
  | { ok: true; brief: ResearchBrief }
  | { ok: false; errors: string[] };

const RECORD_TYPES = new Set<ResearchRecordType>(["job", "company", "market_signal", "resource"]);

export function validateResearchBrief(input: unknown): ResearchBriefResult {
  if (!isRecord(input)) return { ok: false, errors: ["Research brief must be an object."] };

  const errors: string[] = [];
  const topic = boundedText(input.topic, 2, 160);
  if (!topic) errors.push("topic must contain 2–160 characters.");

  const countries = stringList(input.countries, 20, 100, "countries", errors);
  const regions = stringList(input.regions, 30, 100, "regions", errors);
  const industries = stringList(input.industries, 30, 120, "industries", errors);
  const keywords = stringList(input.keywords, 20, 80, "keywords", errors);

  const recordTypes: ResearchRecordType[] = [];
  if (input.recordTypes !== undefined) {
    if (!Array.isArray(input.recordTypes) || input.recordTypes.length > 4) {
      errors.push("recordTypes must be an array containing at most four supported values.");
    } else {
      for (const value of input.recordTypes) {
        if (typeof value !== "string" || !RECORD_TYPES.has(value as ResearchRecordType)) {
          errors.push("recordTypes contains an unsupported value.");
          break;
        }
        if (!recordTypes.includes(value as ResearchRecordType)) recordTypes.push(value as ResearchRecordType);
      }
    }
  }
  if (recordTypes.length === 0 && input.recordTypes === undefined) {
    recordTypes.push("job");
  }

  const publishedAfter = optionalDate(input.publishedAfter, "publishedAfter", errors);
  const publishedBefore = optionalDate(input.publishedBefore, "publishedBefore", errors);
  if (publishedAfter && publishedBefore && Date.parse(publishedAfter) > Date.parse(publishedBefore)) {
    errors.push("publishedAfter must not be later than publishedBefore.");
  }

  const language = input.language === undefined || input.language === null
    ? null
    : boundedText(input.language, 2, 35);
  if (input.language !== undefined && input.language !== null && !language) {
    errors.push("language must contain 2–35 characters.");
  }

  const maxResults = input.maxResults === undefined ? 25 : input.maxResults;
  if (typeof maxResults !== "number" || !Number.isInteger(maxResults) || maxResults < 1 || maxResults > 100) {
    errors.push("maxResults must be an integer between 1 and 100.");
  }

  if (errors.length > 0 || !topic || typeof maxResults !== "number") return { ok: false, errors };
  return {
    ok: true,
    brief: {
      topic,
      countries,
      regions,
      industries,
      keywords,
      recordTypes,
      publishedAfter,
      publishedBefore,
      language,
      maxResults,
    },
  };
}

function stringList(
  value: unknown,
  maxItems: number,
  maxLength: number,
  field: string,
  errors: string[],
): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > maxItems) {
    errors.push(`${field} must be an array containing at most ${maxItems} items.`);
    return [];
  }
  const values: string[] = [];
  for (const item of value) {
    const text = boundedText(item, 1, maxLength);
    if (!text) {
      errors.push(`${field} contains an invalid or empty value.`);
      return [];
    }
    if (!values.some((existing) => existing.toLowerCase() === text.toLowerCase())) values.push(text);
  }
  return values;
}

function optionalDate(value: unknown, field: string, errors: string[]): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) {
    errors.push(`${field} must be a valid date string.`);
    return null;
  }
  return new Date(Date.parse(value)).toISOString();
}

function boundedText(value: unknown, min: number, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/\s+/g, " ");
  return text.length >= min && text.length <= max ? text : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
