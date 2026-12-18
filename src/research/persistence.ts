import cronParser from "cron-parser";
import { ulid } from "ulid";

export interface ResearchKVStore {
  getKV(key: string): string | undefined;
  setKV(key: string, value: string): void;
  deleteKV(key: string): void;
}

export interface SavedResearchSearch {
  id: string;
  name: string;
  keyword: string;
  countries: string[];
  regions: string[];
  industries: string[];
  count: number;
  includePortfolioIssues: boolean;
  includeCompanies: boolean;
  cronExpression: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  lastRunAt: string | null;
  nextRunAt: string;
}

export interface ResearchReportSummary {
  id: string;
  keyword: string;
  createdAt: string;
  recordCount: number;
}

const SEARCH_INDEX_KEY = "research:saved-searches:v1";
const REPORT_INDEX_KEY = "research:reports:v1";
const MAX_SAVED_SEARCHES = 50;
const MAX_REPORTS = 50;
const MAX_REPORT_BYTES = 200_000;
const SEARCH_KEY = (id: string) => `research:saved-search:${id}`;
const REPORT_KEY = (id: string) => `research:report:${id}`;

export function saveResearchSearch(
  db: ResearchKVStore,
  input: Omit<SavedResearchSearch, "id" | "createdAt" | "updatedAt" | "lastRunAt" | "nextRunAt" | "enabled">,
  now = new Date(),
): SavedResearchSearch {
  if (listSavedResearchSearches(db).length >= MAX_SAVED_SEARCHES) {
    throw new Error(`Saved research search limit reached (${MAX_SAVED_SEARCHES}).`);
  }
  if (!input.name.trim() || input.name.length > 80) throw new Error("Search name must contain 1–80 characters.");
  if (!input.keyword.trim() || input.keyword.length > 140) throw new Error("Search keyword must contain 2–140 characters.");
  if (!Number.isInteger(input.count) || input.count < 1 || input.count > 25) throw new Error("Search count must be between 1 and 25.");
  const cronExpression = input.cronExpression.trim();
  const nextRunAt = cronParser.parseExpression(cronExpression, { currentDate: now, tz: "UTC" }).next().toDate().toISOString();
  const timestamp = now.toISOString();
  const entry: SavedResearchSearch = {
    ...input,
    id: ulid(),
    name: input.name.trim(),
    keyword: input.keyword.trim(),
    cronExpression,
    enabled: true,
    createdAt: timestamp,
    updatedAt: timestamp,
    lastRunAt: null,
    nextRunAt,
  };
  db.setKV(SEARCH_KEY(entry.id), JSON.stringify(entry));
  const index = listSearchIds(db);
  index.push(entry.id);
  db.setKV(SEARCH_INDEX_KEY, JSON.stringify(index));
  return entry;
}

export function listSavedResearchSearches(db: ResearchKVStore): SavedResearchSearch[] {
  return listSearchIds(db).flatMap((id) => {
    const raw = db.getKV(SEARCH_KEY(id));
    if (!raw) return [];
    try {
      const item = JSON.parse(raw) as SavedResearchSearch;
      return isSavedSearch(item) ? [item] : [];
    } catch { return []; }
  });
}

export function deleteSavedResearchSearch(db: ResearchKVStore, id: string): boolean {
  if (!/^[0-9A-Z]{26}$/.test(id)) return false;
  const ids = listSearchIds(db);
  if (!ids.includes(id)) return false;
  db.deleteKV(SEARCH_KEY(id));
  db.setKV(SEARCH_INDEX_KEY, JSON.stringify(ids.filter((item) => item !== id)));
  return true;
}

export function getDueResearchSearches(db: ResearchKVStore, now = new Date()): SavedResearchSearch[] {
  return listSavedResearchSearches(db).filter((item) =>
    item.enabled && Number.isFinite(Date.parse(item.nextRunAt)) && Date.parse(item.nextRunAt) <= now.getTime(),
  );
}

export function markResearchSearchRun(db: ResearchKVStore, id: string, now = new Date()): void {
  const raw = db.getKV(SEARCH_KEY(id));
  if (!raw) return;
  try {
    const item = JSON.parse(raw) as SavedResearchSearch;
    if (!isSavedSearch(item)) return;
    const nextRunAt = cronParser.parseExpression(item.cronExpression, { currentDate: now, tz: "UTC" }).next().toDate().toISOString();
    db.setKV(SEARCH_KEY(id), JSON.stringify({
      ...item,
      lastRunAt: now.toISOString(),
      nextRunAt,
      updatedAt: now.toISOString(),
    }));
  } catch {
    // A corrupted or obsolete cron entry is left untouched for owner inspection.
  }
}

export function saveResearchReport(
  db: ResearchKVStore,
  keyword: string,
  report: string,
  recordCount: number,
  now = new Date(),
): ResearchReportSummary {
  if (Buffer.byteLength(report, "utf8") > MAX_REPORT_BYTES) {
    throw new Error(`Research report exceeds the ${MAX_REPORT_BYTES}-byte archive limit.`);
  }
  const ids = listReportIds(db);
  while (ids.length >= MAX_REPORTS) {
    const oldest = ids.shift();
    if (oldest) db.deleteKV(REPORT_KEY(oldest));
  }
  const summary: ResearchReportSummary = {
    id: ulid(),
    keyword: keyword.slice(0, 140),
    createdAt: now.toISOString(),
    recordCount: Math.max(0, Math.min(100, Math.floor(recordCount))),
  };
  db.setKV(REPORT_KEY(summary.id), JSON.stringify({ ...summary, report }));
  ids.push(summary.id);
  db.setKV(REPORT_INDEX_KEY, JSON.stringify(ids));
  return summary;
}

export function listResearchReports(db: ResearchKVStore): ResearchReportSummary[] {
  return listReportIds(db).flatMap((id) => {
    const raw = db.getKV(REPORT_KEY(id));
    if (!raw) return [];
    try {
      const item = JSON.parse(raw) as ResearchReportSummary;
      return typeof item.id === "string" && typeof item.keyword === "string" &&
        typeof item.createdAt === "string" && Number.isInteger(item.recordCount)
        ? [{ id: item.id, keyword: item.keyword, createdAt: item.createdAt, recordCount: item.recordCount }]
        : [];
    } catch { return []; }
  }).reverse();
}

export function readResearchReport(db: ResearchKVStore, id: string): { summary: ResearchReportSummary; report: string } | null {
  if (!/^[0-9A-Z]{26}$/.test(id)) return null;
  const raw = db.getKV(REPORT_KEY(id));
  if (!raw) return null;
  try {
    const item = JSON.parse(raw) as ResearchReportSummary & { report: string };
    if (item.id !== id || typeof item.report !== "string" || typeof item.keyword !== "string" ||
        typeof item.createdAt !== "string" || !Number.isInteger(item.recordCount)) return null;
    return {
      summary: { id: item.id, keyword: item.keyword, createdAt: item.createdAt, recordCount: item.recordCount },
      report: item.report,
    };
  } catch { return null; }
}

export function deleteResearchReport(db: ResearchKVStore, id: string): boolean {
  if (!/^[0-9A-Z]{26}$/.test(id)) return false;
  const ids = listReportIds(db);
  if (!ids.includes(id)) return false;
  db.deleteKV(REPORT_KEY(id));
  db.setKV(REPORT_INDEX_KEY, JSON.stringify(ids.filter((item) => item !== id)));
  return true;
}

function listSearchIds(db: ResearchKVStore): string[] {
  return readIdList(db.getKV(SEARCH_INDEX_KEY));
}
function listReportIds(db: ResearchKVStore): string[] {
  return readIdList(db.getKV(REPORT_INDEX_KEY));
}
function readIdList(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string" && /^[0-9A-Z]{26}$/.test(id)) : [];
  } catch { return []; }
}
function isSavedSearch(value: unknown): value is SavedResearchSearch {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<SavedResearchSearch>;
  return typeof item.id === "string" && typeof item.name === "string" &&
    typeof item.keyword === "string" && typeof item.cronExpression === "string" &&
    typeof item.nextRunAt === "string" && typeof item.enabled === "boolean";
}
