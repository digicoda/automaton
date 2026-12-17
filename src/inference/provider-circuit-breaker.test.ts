import { describe, expect, it } from "vitest";
import { ProviderCircuitBreaker, ProviderCircuitOpenError } from "./provider-circuit-breaker.js";

describe("ProviderCircuitBreaker", () => {
  it("opens after the configured consecutive failures", async () => {
    let now = 1_000;
    const breaker = new ProviderCircuitBreaker("groq", {
      failureThreshold: 2,
      resetTimeoutMs: 500,
      now: () => now,
    });
    await expect(breaker.execute(async () => { throw new Error("503"); })).rejects.toThrow("503");
    await expect(breaker.execute(async () => { throw new Error("429"); })).rejects.toThrow("429");
    expect(breaker.getStatus().state).toBe("open");
    await expect(breaker.execute(async () => "should-not-run")).rejects.toBeInstanceOf(ProviderCircuitOpenError);
    now += 501;
    expect(breaker.getStatus().state).toBe("half_open");
  });

  it("closes again after a successful half-open probe", async () => {
    let now = 10;
    const breaker = new ProviderCircuitBreaker("openrouter", {
      failureThreshold: 1,
      resetTimeoutMs: 100,
      now: () => now,
    });
    await expect(breaker.execute(async () => { throw new Error("offline"); })).rejects.toThrow();
    now += 101;
    await expect(breaker.execute(async () => "ok")).resolves.toBe("ok");
    expect(breaker.getStatus()).toMatchObject({ state: "closed", consecutiveFailures: 0, retryAt: null });
  });

  it("re-opens after a failed half-open probe", async () => {
    let now = 0;
    const breaker = new ProviderCircuitBreaker("groq", {
      failureThreshold: 1,
      resetTimeoutMs: 10,
      now: () => now,
    });
    await expect(breaker.execute(async () => { throw new Error("offline"); })).rejects.toThrow();
    now = 11;
    await expect(breaker.execute(async () => { throw new Error("still offline"); })).rejects.toThrow();
    expect(breaker.getStatus().state).toBe("open");
  });

  it("does not count caller cancellation as a provider failure", async () => {
    const breaker = new ProviderCircuitBreaker("groq", { failureThreshold: 1 });
    const controller = new AbortController();
    controller.abort(new Error("cancelled"));
    await expect(breaker.execute(async () => "unused", controller.signal)).rejects.toThrow("cancelled");
    expect(breaker.getStatus()).toMatchObject({ state: "closed", consecutiveFailures: 0 });
  });
});
