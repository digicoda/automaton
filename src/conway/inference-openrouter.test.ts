import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createInferenceClient } from "./inference.js";

const directories: string[] = [];
const clients: Array<ReturnType<typeof createInferenceClient>> = [];
function createTrackedInferenceClient(options: Parameters<typeof createInferenceClient>[0]) {
  const client = createInferenceClient(options);
  clients.push(client);
  return client;
}
function quotaPath() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "automaton-inference-"));
  directories.push(directory);
  return path.join(directory, "quota.sqlite");
}
function ollamaCompletion(model: string) {
  return new Response(JSON.stringify({
    model,
    created_at: "2026-12-17T00:00:00Z",
    message: { role: "assistant", content: "working response" },
    done: true,
    done_reason: "stop",
    prompt_eval_count: 8,
    eval_count: 4,
  }), { status: 200, headers: { "Content-Type": "application/json" } });
}

function completion(model: string) {
  return new Response(JSON.stringify({
    id: "test-response",
    model,
    choices: [{ finish_reason: "stop", message: { role: "assistant", content: "working response" } }],
    usage: { prompt_tokens: 8, completion_tokens: 4, total_tokens: 12 },
  }), { status: 200, headers: { "Content-Type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  for (const client of clients.splice(0)) client.close?.();
  for (const directory of directories.splice(0)) fs.rmSync(directory, { recursive: true, force: true });
});

describe("OpenRouter free-first runtime routing", () => {
  it("releases the persistent quota ledger on close and permits repeated shutdown cleanup", () => {
    const client = createTrackedInferenceClient({
      apiUrl: "https://api.conway.tech",
      apiKey: "",
      defaultModel: "qwen2.5:3b",
      maxTokens: 128,
      ollamaBaseUrl: "http://localhost:11434",
      openrouterApiKey: "test-openrouter-key",
      openrouterQuotaDbPath: quotaPath(),
      getModelProvider: () => "ollama",
    });

    expect(() => client.close?.()).not.toThrow();
    expect(() => client.close?.()).not.toThrow();
  });
  it("does not use an environment key unless the caller explicitly opts in", async () => {
    const requests: string[] = [];
    vi.stubEnv("OPENROUTER_API_KEY", "environment-key-must-not-be-used");
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      requests.push(url);
      if (url.includes("localhost:11434")) return ollamaCompletion("qwen2.5:3b");
      throw new Error("Unexpected external request " + url);
    }));
    const client = createTrackedInferenceClient({
      apiUrl: "https://api.conway.tech",
      apiKey: "",
      defaultModel: "qwen2.5:3b",
      maxTokens: 128,
      ollamaBaseUrl: "http://localhost:11434",
      openrouterQuotaDbPath: quotaPath(),
      getModelProvider: () => "ollama",
    });
    const result = await client.chat([{ role: "user", content: "private local prompt" }]);
    expect(result.model).toBe("qwen2.5:3b");
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain("localhost:11434");
  });

  it("propagates a caller abort through the inference client to Ollama", async () => {
    let requestCount = 0;
    vi.stubGlobal("fetch", vi.fn((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        requestCount++;
        init?.signal?.addEventListener(
          "abort",
          () => reject(new DOMException("Aborted", "AbortError")),
          { once: true },
        );
      }),
    ));

    const client = createTrackedInferenceClient({
      apiUrl: "https://api.conway.tech",
      apiKey: "",
      defaultModel: "qwen2.5:3b",
      maxTokens: 128,
      ollamaBaseUrl: "http://localhost:11434",
      getModelProvider: () => "ollama",
    });
    const controller = new AbortController();
    const pending = client.chat(
      [{ role: "user", content: "cancel this request" }],
      { signal: controller.signal },
    );
    await Promise.resolve();
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(requestCount).toBe(1);
  });

  it("does not start Ollama fallback when cancellation interrupts quota verification", async () => {
    const requests: string[] = [];
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      requests.push(String(input));
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => reject(new DOMException("Aborted", "AbortError")),
          { once: true },
        );
      });
    }));

    const client = createTrackedInferenceClient({
      apiUrl: "https://api.conway.tech",
      apiKey: "",
      defaultModel: "qwen2.5:3b",
      maxTokens: 128,
      ollamaBaseUrl: "http://localhost:11434",
      openrouterApiKey: "test-openrouter-key",
      openrouterQuotaDbPath: quotaPath(),
      getModelProvider: () => "ollama",
    });
    const controller = new AbortController();
    const pending = client.chat(
      [{ role: "user", content: "cancel during quota check" }],
      { signal: controller.signal, workload: "research" },
    );
    await Promise.resolve();
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain("openrouter.ai/api/v1/key");
  });

  it("uses the free-only OpenRouter route before Ollama when quota is available", async () => {
    const requests: Array<{ url: string; body?: any }> = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      requests.push({ url, body });
      if (url.endsWith("/api/v1/key")) {
        return new Response(JSON.stringify({ data: { free_model_daily_requests: { used: 3, limit: 50 } } }), { status: 200 });
      }
      if (url.includes("openrouter.ai")) return completion("free-provider/model");
      if (url.includes("localhost:11434")) return ollamaCompletion("qwen2.5:3b");
      throw new Error("Unexpected URL " + url);
    }));

    const client = createTrackedInferenceClient({
      apiUrl: "https://api.conway.tech",
      apiKey: "",
      defaultModel: "qwen2.5:3b",
      maxTokens: 128,
      ollamaBaseUrl: "http://localhost:11434",
      openrouterApiKey: "test-openrouter-key",
      openrouterQuotaDbPath: quotaPath(),
      getModelProvider: () => "ollama",
    });
    const result = await client.chat([{ role: "user", content: "test" }], { workload: "research" });
    expect(result.message.content).toBe("working response");
    expect(requests.some((request) => request.url.includes("openrouter.ai/api/v1/chat/completions") && request.body?.model === "openrouter/free")).toBe(true);
    expect(requests.some((request) => request.url.includes("localhost:11434"))).toBe(false);
  });


  it("fails closed to Ollama when the API cannot verify free quota metadata", async () => {
    const requests: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      requests.push(url);
      if (url.endsWith("/api/v1/key")) return new Response("unauthorized", { status: 401 });
      if (url.includes("localhost:11434")) return ollamaCompletion("qwen2.5:3b");
      throw new Error("Unverified free API must not be called");
    }));

    const client = createTrackedInferenceClient({
      apiUrl: "https://api.conway.tech",
      apiKey: "",
      defaultModel: "qwen2.5:3b",
      maxTokens: 128,
      ollamaBaseUrl: "http://localhost:11434",
      openrouterApiKey: "test-openrouter-key",
      openrouterQuotaDbPath: quotaPath(),
      getModelProvider: () => "ollama",
    });
    const result = await client.chat([{ role: "user", content: "test" }], { workload: "research" });
    expect(result.model).toBe("qwen2.5:3b");
    expect(requests.some((url) => url.includes("localhost:11434"))).toBe(true);
    expect(requests.some((url) => url.includes("openrouter.ai/api/v1/chat/completions"))).toBe(false);
  });

  it("keeps Ollama available when repeated OpenRouter failures open its circuit breaker", async () => {
    let quotaRequests = 0;
    let localRequests = 0;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/key")) {
        quotaRequests++;
        throw new TypeError("simulated OpenRouter network outage");
      }
      if (url.includes("localhost:11434")) {
        localRequests++;
        return ollamaCompletion("qwen2.5:3b");
      }
      throw new Error("Unexpected request " + url);
    }));

    const client = createTrackedInferenceClient({
      apiUrl: "https://api.conway.tech",
      apiKey: "",
      defaultModel: "qwen2.5:3b",
      maxTokens: 128,
      ollamaBaseUrl: "http://localhost:11434",
      openrouterApiKey: "test-openrouter-key",
      openrouterQuotaDbPath: quotaPath(),
      getModelProvider: () => "ollama",
    });

    const first = await client.chat([{ role: "user", content: "first" }], { workload: "research" });
    const second = await client.chat([{ role: "user", content: "second" }], { workload: "research" });
    expect(first.model).toBe("qwen2.5:3b");
    expect(second.model).toBe("qwen2.5:3b");
    expect(quotaRequests).toBeGreaterThan(1);
    expect(localRequests).toBe(2);
  });

  it("falls back to Ollama when the live free daily quota is exhausted", async () => {
    const requests: Array<{ url: string; body?: any }> = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      requests.push({ url, body });
      if (url.endsWith("/api/v1/key")) {
        return new Response(JSON.stringify({ data: { free_model_daily_requests: { used: 50, limit: 50 } } }), { status: 200 });
      }
      if (url.includes("localhost:11434")) return ollamaCompletion("qwen2.5:3b");
      throw new Error("OpenRouter should not be called after quota exhaustion");
    }));

    const client = createTrackedInferenceClient({
      apiUrl: "https://api.conway.tech",
      apiKey: "",
      defaultModel: "qwen2.5:3b",
      maxTokens: 128,
      ollamaBaseUrl: "http://localhost:11434",
      openrouterApiKey: "test-openrouter-key",
      openrouterQuotaDbPath: quotaPath(),
      getModelProvider: () => "ollama",
    });
    const result = await client.chat([{ role: "user", content: "test" }]);
    expect(result.model).toBe("qwen2.5:3b");
    expect(requests.some((request) => request.url.includes("localhost:11434") && request.body?.model === "qwen2.5:3b")).toBe(true);
    expect(requests.some((request) => request.url.includes("openrouter.ai/api/v1/chat/completions"))).toBe(false);
  });
  it("uses the opted-in Groq Free Plan before OpenRouter and Ollama", async () => {
    const requests: Array<{ url: string; body?: any; authorization?: string }> = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      requests.push({ url, body, authorization: new Headers(init?.headers).get("Authorization") || undefined });
      if (url.includes("api.groq.com")) return completion("openai/gpt-oss-20b");
      if (url.includes("localhost:11434")) return ollamaCompletion("qwen2.5:3b");
      throw new Error("Unexpected external request " + url);
    }));
    const client = createTrackedInferenceClient({
      apiUrl: "https://api.conway.tech", apiKey: "", defaultModel: "qwen2.5:3b", maxTokens: 128,
      ollamaBaseUrl: "http://localhost:11434", groqApiKey: "test-groq-key", groqFreeEnabled: true,
      groqQuotaDbPath: quotaPath(), getModelProvider: () => "ollama",
    });
    const result = await client.chat([{ role: "user", content: "non-sensitive test prompt" }], { workload: "research" });
    expect(result.model).toBe("openai/gpt-oss-20b");
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(requests[0].body?.model).toBe("openai/gpt-oss-20b");
    expect(requests[0].authorization).toBe("Bearer test-groq-key");
  });

  it("falls back to Ollama immediately when Groq Free Plan returns a rate-limit response", async () => {
    const requests: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input); requests.push(url);
      if (url.includes("api.groq.com")) return new Response("rate limited", { status: 429 });
      if (url.includes("localhost:11434")) return ollamaCompletion("qwen2.5:3b");
      throw new Error("Unexpected request " + url);
    }));
    const client = createTrackedInferenceClient({
      apiUrl: "https://api.conway.tech", apiKey: "", defaultModel: "qwen2.5:3b", maxTokens: 128,
      ollamaBaseUrl: "http://localhost:11434", groqApiKey: "test-groq-key", groqFreeEnabled: true,
      groqQuotaDbPath: quotaPath(), getModelProvider: () => "ollama",
    });
    const result = await client.chat([{ role: "user", content: "non-sensitive test prompt" }], { workload: "research" });
    expect(result.model).toBe("qwen2.5:3b");
    expect(requests.some((url) => url.includes("api.groq.com"))).toBe(true);
    expect(requests.some((url) => url.includes("localhost:11434"))).toBe(true);
    expect(requests.some((url) => url.includes("conway"))).toBe(false);
  });

  it("does not use Groq credentials unless its free-plan opt-in is passed", async () => {
    const requests: string[] = [];
    vi.stubEnv("GROQ_API_KEY", "must-not-be-read-implicitly");
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input); requests.push(url);
      if (url.includes("localhost:11434")) return ollamaCompletion("qwen2.5:3b");
      throw new Error("Unexpected request " + url);
    }));
    const client = createTrackedInferenceClient({
      apiUrl: "https://api.conway.tech", apiKey: "", defaultModel: "qwen2.5:3b", maxTokens: 128,
      ollamaBaseUrl: "http://localhost:11434", groqQuotaDbPath: quotaPath(),
      getModelProvider: () => "ollama",
    });
    await client.chat([{ role: "user", content: "private local prompt" }]);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain("localhost:11434");
  });

  it("propagates Groq request cancellation without starting an Ollama fallback", async () => {
    const requests: string[] = [];
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      requests.push(String(input));
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
      });
    }));
    const client = createTrackedInferenceClient({
      apiUrl: "https://api.conway.tech", apiKey: "", defaultModel: "qwen2.5:3b", maxTokens: 128,
      ollamaBaseUrl: "http://localhost:11434", groqApiKey: "test-groq-key", groqFreeEnabled: true,
      groqQuotaDbPath: quotaPath(), getModelProvider: () => "ollama",
    });
    const controller = new AbortController();
    const pending = client.chat([{ role: "user", content: "cancel request" }], { signal: controller.signal, workload: "research" });
    await Promise.resolve();
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain("api.groq.com");
  });

});
