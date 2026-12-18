import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export interface FreeProviderQuotaStatus {
  providerId: string;
  dailyLimit: number;
  dailyUsed: number;
  dailyRemaining: number;
  perMinuteLimit: number;
  minuteUsed: number;
  minuteRemaining: number;
  resetAtUtc: string;
}

/**
 * Conservative local guard for providers whose account quotas vary by model
 * and organization. These are Automaton safety ceilings, not vendor promises.
 * Reservations are recorded before HTTP requests so failures cannot bypass
 * the local budget.
 */
export class FreeProviderQuotaManager {
  private readonly db: InstanceType<typeof Database>;
  constructor(
    databasePath: string,
    private readonly providerId: string,
    private readonly dailyLimit = 50,
    private readonly perMinuteLimit = 8,
  ) {
    if (!/^[a-z0-9_-]{2,40}$/.test(providerId)) throw new Error("Invalid free provider ID.");
    if (!Number.isSafeInteger(dailyLimit) || dailyLimit < 1 ||
        !Number.isSafeInteger(perMinuteLimit) || perMinuteLimit < 1) {
      throw new Error("Free provider quota limits must be positive integers.");
    }
    fs.mkdirSync(path.dirname(databasePath), { recursive: true, mode: 0o700 });
    this.db = new Database(databasePath);
    try { fs.chmodSync(databasePath, 0o600); } catch { /* Windows ACLs apply. */ }
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("busy_timeout = 5000");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS free_provider_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        provider_id TEXT NOT NULL,
        requested_at_ms INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_free_provider_requests
        ON free_provider_requests(provider_id, requested_at_ms);
    `);
  }

  reserveRequest(now = new Date()): FreeProviderQuotaStatus {
    const dayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const minuteStart = now.getTime() - 60_000;
    const reserve = this.db.transaction(() => {
      const counts = this.db.prepare(`
        SELECT
          SUM(CASE WHEN requested_at_ms >= ? THEN 1 ELSE 0 END) AS day_count,
          SUM(CASE WHEN requested_at_ms > ? THEN 1 ELSE 0 END) AS minute_count
        FROM free_provider_requests WHERE provider_id = ?
      `).get(dayStart, minuteStart, this.providerId) as {day_count?: number|null; minute_count?: number|null};
      const dayUsed = Number(counts.day_count ?? 0);
      const minuteUsed = Number(counts.minute_count ?? 0);
      if (dayUsed >= this.dailyLimit) throw new Error(`${this.providerId} local daily free quota guard reached (${dayUsed}/${this.dailyLimit}).`);
      if (minuteUsed >= this.perMinuteLimit) throw new Error(`${this.providerId} local rolling-minute free quota guard reached (${minuteUsed}/${this.perMinuteLimit}).`);
      this.db.prepare("INSERT INTO free_provider_requests(provider_id, requested_at_ms) VALUES(?, ?)")
        .run(this.providerId, now.getTime());
      this.db.prepare("DELETE FROM free_provider_requests WHERE requested_at_ms < ?")
        .run(dayStart);
      return {dayUsed: dayUsed + 1, minuteUsed: minuteUsed + 1};
    });
    const counts = reserve.immediate();
    return this.status(counts.dayUsed, counts.minuteUsed, now);
  }

  getStatus(now = new Date()): FreeProviderQuotaStatus {
    const dayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const counts = this.db.prepare(`
      SELECT
        SUM(CASE WHEN requested_at_ms >= ? THEN 1 ELSE 0 END) AS day_count,
        SUM(CASE WHEN requested_at_ms > ? THEN 1 ELSE 0 END) AS minute_count
      FROM free_provider_requests WHERE provider_id = ?
    `).get(dayStart, now.getTime() - 60_000, this.providerId) as {day_count?: number|null; minute_count?: number|null};
    return this.status(Number(counts.day_count ?? 0), Number(counts.minute_count ?? 0), now);
  }

  close(): void { this.db.close(); }

  private status(dayUsed: number, minuteUsed: number, now: Date): FreeProviderQuotaStatus {
    const reset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()+1));
    return {
      providerId: this.providerId,
      dailyLimit: this.dailyLimit,
      dailyUsed: dayUsed,
      dailyRemaining: Math.max(0, this.dailyLimit-dayUsed),
      perMinuteLimit: this.perMinuteLimit,
      minuteUsed,
      minuteRemaining: Math.max(0, this.perMinuteLimit-minuteUsed),
      resetAtUtc: reset.toISOString(),
    };
  }
}
