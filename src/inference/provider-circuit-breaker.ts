export type CircuitState = "closed" | "open" | "half_open";

export interface CircuitBreakerOptions {
  failureThreshold?: number;
  resetTimeoutMs?: number;
  now?: () => number;
}

export interface CircuitBreakerStatus {
  state: CircuitState;
  consecutiveFailures: number;
  failureThreshold: number;
  retryAt: number | null;
  probeInFlight: boolean;
}

/** Small in-memory breaker for optional remote inference routes. */
export class ProviderCircuitOpenError extends Error {
  constructor(
    readonly providerId: string,
    readonly retryAt: number,
  ) {
    super(`Provider circuit "${providerId}" is open until ${new Date(retryAt).toISOString()}.`);
    this.name = "ProviderCircuitOpenError";
  }
}

export class ProviderCircuitBreaker {
  private failures = 0;
  private openedAt: number | null = null;
  private probeInFlight = false;
  private readonly failureThreshold: number;
  private readonly resetTimeoutMs: number;
  private readonly now: () => number;

  constructor(
    private readonly providerId: string,
    options: CircuitBreakerOptions = {},
  ) {
    if (!/^[a-z0-9_-]{2,40}$/.test(providerId)) throw new Error("Invalid provider ID.");
    this.failureThreshold = options.failureThreshold ?? 3;
    this.resetTimeoutMs = options.resetTimeoutMs ?? 30_000;
    this.now = options.now ?? Date.now;
    if (!Number.isSafeInteger(this.failureThreshold) || this.failureThreshold < 1) {
      throw new Error("Circuit failure threshold must be a positive integer.");
    }
    if (!Number.isSafeInteger(this.resetTimeoutMs) || this.resetTimeoutMs < 1) {
      throw new Error("Circuit reset timeout must be a positive integer.");
    }
  }

  getStatus(): CircuitBreakerStatus {
    const now = this.now();
    if (this.openedAt !== null && now - this.openedAt >= this.resetTimeoutMs) {
      return {
        state: "half_open",
        consecutiveFailures: this.failures,
        failureThreshold: this.failureThreshold,
        retryAt: this.openedAt + this.resetTimeoutMs,
        probeInFlight: this.probeInFlight,
      };
    }
    return {
      state: this.openedAt === null ? "closed" : "open",
      consecutiveFailures: this.failures,
      failureThreshold: this.failureThreshold,
      retryAt: this.openedAt === null ? null : this.openedAt + this.resetTimeoutMs,
      probeInFlight: this.probeInFlight,
    };
  }

  async execute<T>(operation: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) throw signal.reason ?? new Error("Operation cancelled.");
    const now = this.now();
    const halfOpen = this.openedAt !== null && now - this.openedAt >= this.resetTimeoutMs;

    if (this.openedAt !== null && !halfOpen) {
      throw new ProviderCircuitOpenError(this.providerId, this.openedAt + this.resetTimeoutMs);
    }
    if (halfOpen && this.probeInFlight) {
      throw new ProviderCircuitOpenError(this.providerId, this.now() + this.resetTimeoutMs);
    }
    if (halfOpen) this.probeInFlight = true;

    try {
      const result = await operation();
      this.failures = 0;
      this.openedAt = null;
      return result;
    } catch (error) {
      // Caller cancellation is not a provider-health failure.
      if (!signal?.aborted) {
        this.failures += 1;
        if (halfOpen || this.failures >= this.failureThreshold) {
          this.openedAt = this.now();
        }
      }
      throw error;
    } finally {
      if (halfOpen) this.probeInFlight = false;
    }
  }
}
