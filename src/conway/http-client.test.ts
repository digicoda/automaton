import { afterEach, describe, expect, it, vi } from "vitest";
import { ResilientHttpClient } from "./http-client.js";

describe("ResilientHttpClient caller cancellation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("forwards the caller signal to fetch and stops without retrying when aborted", async () => {
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        if (signal?.aborted) {
          reject(new DOMException("Aborted", "AbortError"));
          return;
        }
        signal?.addEventListener(
          "abort",
          () => reject(new DOMException("Aborted", "AbortError")),
          { once: true },
        );
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = new ResilientHttpClient({
      baseTimeout: 5_000,
      maxRetries: 3,
      backoffBase: 1,
      backoffMax: 1,
    });
    const caller = new AbortController();
    const pending = client.request("https://example.com/api", {
      method: "GET",
      signal: caller.signal,
    });

    await Promise.resolve();
    caller.abort();

    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
    expect(client.getConsecutiveFailures()).toBe(0);
    expect(client.isCircuitOpen()).toBe(false);
  });

  it("does not start a request when the caller signal is already aborted", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const client = new ResilientHttpClient();
    const caller = new AbortController();
    caller.abort();

    await expect(
      client.request("https://example.com/api", { signal: caller.signal }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
