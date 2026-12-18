import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { FreeProviderQuotaManager } from "./free-provider-quota.js";

const dirs: string[] = [];
function makeManager(daily = 3, perMinute = 2) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "automaton-free-quota-"));
  dirs.push(dir);
  return new FreeProviderQuotaManager(path.join(dir, "quota.sqlite"), "groq", daily, perMinute);
}
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("FreeProviderQuotaManager", () => {
  it("reserves before a request and enforces rolling minute limits", () => {
    const manager = makeManager();
    const now = new Date("2026-12-17T12:00:00.000Z");
    expect(manager.reserveRequest(now).dailyUsed).toBe(1);
    expect(manager.reserveRequest(new Date(now.getTime()+1000)).minuteUsed).toBe(2);
    expect(() => manager.reserveRequest(new Date(now.getTime()+2000))).toThrow(/minute free quota guard/);
    manager.close();
  });
  it("persists daily usage across manager restarts", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "automaton-free-quota-persist-"));
    dirs.push(dir);
    const db = path.join(dir, "quota.sqlite");
    const now = new Date("2026-12-17T12:00:00.000Z");
    const first = new FreeProviderQuotaManager(db, "groq", 2, 5);
    first.reserveRequest(now);
    first.close();
    const second = new FreeProviderQuotaManager(db, "groq", 2, 5);
    expect(second.getStatus(now).dailyUsed).toBe(1);
    second.reserveRequest(new Date(now.getTime()+61_000));
    expect(() => second.reserveRequest(new Date(now.getTime()+122_000))).toThrow(/daily free quota guard/);
    second.close();
  });
  it("does not allow malformed provider IDs or unbounded limits", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "automaton-free-quota-invalid-"));
    dirs.push(dir);
    expect(() => new FreeProviderQuotaManager(path.join(dir,"x.sqlite"), "../groq")).toThrow(/Invalid free provider ID/);
    expect(() => new FreeProviderQuotaManager(path.join(dir,"x.sqlite"), "groq", 0, 5)).toThrow(/positive integers/);
  });
});
