import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { OpenRouterQuotaManager } from "./openrouter-quota.js";

const directories: string[] = [];
const ledgers: OpenRouterQuotaManager[] = [];
function trackLedger(ledger: OpenRouterQuotaManager): OpenRouterQuotaManager {
  ledgers.push(ledger);
  return ledger;
}
function createLedger() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "automaton-quota-"));
  directories.push(directory);
  return trackLedger(new OpenRouterQuotaManager(path.join(directory, "quota.sqlite")));
}

afterEach(() => {
  for (const ledger of ledgers.splice(0)) {
    ledger.close();
  }
  for (const directory of directories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe("OpenRouterQuotaManager", () => {
  it("persists and enforces the free daily and per-minute limits", () => {
    const ledger = createLedger();
    const now = new Date("2026-12-16T12:00:00.000Z");
    for (let i = 0; i < 20; i += 1) ledger.reserveRequest(now);
    expect(ledger.getStatus(now).minuteRemaining).toBe(0);
    expect(() => ledger.reserveRequest(now)).toThrow(/rolling 60-second quota exhausted/);
    const reopened = trackLedger(new OpenRouterQuotaManager(path.join(directories[0], "quota.sqlite")));
    expect(reopened.getStatus(now).dailyUsed).toBe(20);
  });

  it("uses authoritative remote daily usage and account limit", () => {
    const ledger = createLedger();
    const now = new Date("2026-12-16T12:00:00.000Z");
    ledger.syncRemoteDailyUsage(47, 50, now);
    expect(ledger.getStatus(now).dailyRemaining).toBe(3);
    ledger.reserveRequest(now);
    expect(ledger.getStatus(now).dailyUsed).toBe(48);
  });

  it("stops at the default 50-request free daily allowance", () => {
    const ledger = createLedger();
    const now = new Date("2026-12-16T00:00:00.000Z");
    for (let i = 0; i < 50; i += 1) {
      // Use distinct minute buckets to isolate the daily limit.
      ledger.reserveRequest(new Date(now.getTime() + i * 60_000));
    }
    expect(ledger.getStatus(new Date(now.getTime() + 49 * 60_000)).dailyRemaining).toBe(0);
    expect(() => ledger.reserveRequest(new Date(now.getTime() + 50 * 60_000))).toThrow(/daily quota exhausted/);
  });
});
