/**
 * Persistent OpenRouter free-tier quota ledger.
 *
 * Reservations are committed before network calls because OpenRouter counts
 * failed free-model attempts against the daily allowance. SQLite transactions
 * make the local limit safe across multiple Automaton processes.
 */
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export interface FreeQuotaStatus {
  dailyLimit: number;
  dailyUsed: number;
  dailyRemaining: number;
  perMinuteLimit: number;
  minuteUsed: number;
  minuteRemaining: number;
  resetAtUtc: string;
}

export class OpenRouterQuotaManager {
  private readonly db: InstanceType<typeof Database>;
  private dailyLimit: number;
  private readonly perMinuteLimit: number;

  constructor(databasePath: string, dailyLimit = 50, perMinuteLimit = 20) {
    this.dailyLimit = dailyLimit;
    this.perMinuteLimit = perMinuteLimit;
    const directory = path.dirname(databasePath);
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    this.db = new Database(databasePath);
    try {
      fs.chmodSync(databasePath, 0o600);
    } catch {
      // Windows may not implement POSIX permission bits; the config directory
      // remains owner-scoped and SQLite still uses the current user's ACL.
    }
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("busy_timeout = 5000");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS free_provider_quota (
        provider TEXT NOT NULL,
        window_type TEXT NOT NULL CHECK(window_type IN ('day','minute')),
        window_key TEXT NOT NULL,
        request_count INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        PRIMARY KEY(provider, window_type, window_key)
      );
      CREATE INDEX IF NOT EXISTS idx_free_provider_quota_updated
        ON free_provider_quota(updated_at);
      CREATE TABLE IF NOT EXISTS free_provider_quota_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        provider TEXT NOT NULL,
        requested_at_ms INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_free_provider_quota_events_window
        ON free_provider_quota_events(provider, requested_at_ms);
    `);
  }

  reserveRequest(now = new Date()): FreeQuotaStatus {
    const dayKey = now.toISOString().slice(0, 10);
    const timestamp = now.toISOString();

    const reserve = this.db.transaction(() => {
      const read = this.db.prepare(
        "SELECT request_count FROM free_provider_quota WHERE provider = ? AND window_type = ? AND window_key = ?",
      );
      const dayUsed = Number((read.get("openrouter", "day", dayKey) as { request_count?: number } | undefined)?.request_count ?? 0);
      const minuteUsed = Number((this.db.prepare(
        "SELECT COUNT(*) AS count FROM free_provider_quota_events WHERE provider = ? AND requested_at_ms > ?",
      ).get("openrouter", now.getTime() - 60_000) as { count?: number } | undefined)?.count ?? 0);
      if (dayUsed >= this.dailyLimit) {
        throw new Error(`OpenRouter free daily quota exhausted (${dayUsed}/${this.dailyLimit}); using Ollama instead.`);
      }
      if (minuteUsed >= this.perMinuteLimit) {
        throw new Error(`OpenRouter free rolling 60-second quota exhausted (${minuteUsed}/${this.perMinuteLimit}); using Ollama instead.`);
      }
      this.db.prepare(`
        INSERT INTO free_provider_quota(provider, window_type, window_key, request_count, updated_at)
        VALUES('openrouter', 'day', ?, 1, ?)
        ON CONFLICT(provider, window_type, window_key)
        DO UPDATE SET request_count = request_count + 1, updated_at = excluded.updated_at
      `).run(dayKey, timestamp);
      this.db.prepare("INSERT INTO free_provider_quota_events(provider, requested_at_ms) VALUES('openrouter', ?)")
        .run(now.getTime());
      this.db.prepare("DELETE FROM free_provider_quota_events WHERE requested_at_ms < ?")
        .run(now.getTime() - 24 * 60 * 60 * 1000);
      return { dayUsed: dayUsed + 1, minuteUsed: minuteUsed + 1 };
    });

    const counts = reserve.immediate();
    return this.toStatus(counts.dayUsed, counts.minuteUsed, now);
  }

  /** Synchronize the UTC daily counter with OpenRouter's authoritative key metadata. */
  syncRemoteDailyUsage(used: number, limit: number, now = new Date()): void {
    if (!Number.isSafeInteger(used) || used < 0 || !Number.isSafeInteger(limit) || limit < 1) return;
    this.dailyLimit = limit;
    const dayKey = now.toISOString().slice(0, 10);
    const timestamp = now.toISOString();
    this.db.prepare(`
      INSERT INTO free_provider_quota(provider, window_type, window_key, request_count, updated_at)
      VALUES('openrouter', 'day', ?, ?, ?)
      ON CONFLICT(provider, window_type, window_key)
      DO UPDATE SET request_count = MAX(request_count, excluded.request_count), updated_at = excluded.updated_at
    `).run(dayKey, used, timestamp);
  }

  getStatus(now = new Date()): FreeQuotaStatus {
    const dayKey = now.toISOString().slice(0, 10);
    const read = this.db.prepare(
      "SELECT request_count FROM free_provider_quota WHERE provider = ? AND window_type = ? AND window_key = ?",
    );
    const dayUsed = Number((read.get("openrouter", "day", dayKey) as { request_count?: number } | undefined)?.request_count ?? 0);
    const minuteUsed = Number((this.db.prepare(
      "SELECT COUNT(*) AS count FROM free_provider_quota_events WHERE provider = ? AND requested_at_ms > ?",
    ).get("openrouter", now.getTime() - 60_000) as { count?: number } | undefined)?.count ?? 0);
    return this.toStatus(dayUsed, minuteUsed, now);
  }

  close(): void {
    this.db.close();
  }

  private toStatus(dayUsed: number, minuteUsed: number, now: Date): FreeQuotaStatus {
    const nextUtcDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
    return {
      dailyLimit: this.dailyLimit,
      dailyUsed: dayUsed,
      dailyRemaining: Math.max(0, this.dailyLimit - dayUsed),
      perMinuteLimit: this.perMinuteLimit,
      minuteUsed,
      minuteRemaining: Math.max(0, this.perMinuteLimit - minuteUsed),
      resetAtUtc: nextUtcDay.toISOString(),
    };
  }
}
