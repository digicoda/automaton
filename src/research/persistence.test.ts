import { describe, expect, it } from "vitest";
import {
  deleteResearchReport,
  deleteSavedResearchSearch,
  getDueResearchSearches,
  listResearchReports,
  listSavedResearchSearches,
  markResearchSearchRun,
  readResearchReport,
  saveResearchReport,
  saveResearchSearch,
  type ResearchKVStore,
} from "./persistence.js";

function memoryDb(): ResearchKVStore {
  const values = new Map<string, string>();
  return {
    getKV: (key) => values.get(key),
    setKV: (key, value) => { values.set(key, value); },
    deleteKV: (key) => { values.delete(key); },
  };
}

describe("research persistence", () => {
  it("saves, lists, reads and deletes bounded reports", () => {
    const db = memoryDb();
    const report = saveResearchReport(db, "AI automation", '{"resultCount":2}', 2, new Date("2026-12-18T10:00:00Z"));
    expect(listResearchReports(db)).toHaveLength(1);
    expect(readResearchReport(db, report.id)?.report).toBe('{"resultCount":2}');
    expect(deleteResearchReport(db, report.id)).toBe(true);
    expect(readResearchReport(db, report.id)).toBeNull();
    expect(listResearchReports(db)).toEqual([]);
  });

  it("rejects oversized reports and limits saved reports", () => {
    const db = memoryDb();
    expect(() => saveResearchReport(db, "large", "x".repeat(200_001), 0)).toThrow("archive limit");
    for (let i = 0; i < 51; i++) saveResearchReport(db, "q" + i, "{}", 0);
    expect(listResearchReports(db)).toHaveLength(50);
  });

  it("validates cron schedules and returns due saved searches", () => {
    const db = memoryDb();
    expect(() => saveResearchSearch(db, {
      name: "bad", keyword: "AI", countries: [], regions: [], industries: [],
      count: 10, includePortfolioIssues: false, includeCompanies: false, cronExpression: "not a cron",
    })).toThrow();
    const saved = saveResearchSearch(db, {
      name: "Daily AI jobs", keyword: "AI automation", countries: ["Pakistan"], regions: [],
      industries: [], count: 10, includePortfolioIssues: false, includeCompanies: false,
      cronExpression: "0 9 * * *",
    }, new Date("2026-12-18T00:00:00Z"));
    expect(listSavedResearchSearches(db)).toHaveLength(1);
    expect(getDueResearchSearches(db, new Date(saved.nextRunAt))).toHaveLength(1);
    markResearchSearchRun(db, saved.id, new Date(saved.nextRunAt));
    expect(getDueResearchSearches(db, new Date(saved.nextRunAt))).toHaveLength(0);
    expect(deleteSavedResearchSearch(db, saved.id)).toBe(true);
    expect(listSavedResearchSearches(db)).toEqual([]);
  });
});
