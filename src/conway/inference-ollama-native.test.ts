import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createInferenceClient } from "./inference.js";
import { getOllamaRuntimeProfile } from "../inference/ollama-runtime-profile.js";

const tempDirs: string[] = [];
const clients: Array<ReturnType<typeof createInferenceClient>> = [];
function tempDb(name: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "automaton-native-ollama-"));
  tempDirs.push(dir);
  return path.join(dir, name + ".sqlite");
}
function client(options: Partial<Parameters<typeof createInferenceClient>[0]> = {}) {
  const instance = createInferenceClient({
    apiUrl: "https://api.conway.tech",
    apiKey: "",
    defaultModel: "qwen2.5:3b",
    maxTokens: 256,
    ollamaBaseUrl: "http://localhost:11434/v1",
    getModelProvider: () => "ollama",
    ...options,
  });
  clients.push(instance);
  return instance;
}
function nativeReply() {
  return new Response(JSON.stringify({
    model: "qwen2.5:3b",
    created_at: "2026-12-17T00:00:00Z",
    message: {
      role: "assistant",
      content: "",
      tool_calls: [{ function: { name: "workspace_list_files", arguments: { path: "." } } }],
    },
    done: true,
    done_reason: "stop",
    prompt_eval_count: 12,
    eval_count: 3,
  }), { status: 200, headers: { "Content-Type": "application/json" } });
}
function openAiReply(model: string) {
  return new Response(JSON.stringify({
    id: "remote-test",
    model,
    choices: [{ finish_reason: "stop", message: { role: "assistant", content: "remote research answer" } }],
    usage: { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15 },
  }), { status: 200, headers: { "Content-Type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  for (const instance of clients.splice(0)) instance.close?.();
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("native Ollama runtime and workload-aware provider policy", () => {
  it("applies detected context, batch, thread, keep-alive and tool settings to native /api/chat", async () => {
    let capturedUrl = "";
    let capturedBody: any;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedBody = JSON.parse(String(init?.body));
      return nativeReply();
    }));
    const instance = client();
    const result = await instance.chat([
      { role: "system", content: "Use tools carefully." },
      { role: "user", content: "List workspace files." },
    ], {
      workload: "coding",
      tools: [{ type: "function", function: { name: "workspace_list_files", description: "List files", parameters: { type: "object" } } }],
    });
    const profile = getOllamaRuntimeProfile();
    expect(capturedUrl).toBe("http://localhost:11434/api/chat");
    expect(capturedBody.options).toMatchObject({
      num_ctx: profile.recommendedContextTokens,
      num_batch: profile.recommendedBatchSize,
      num_thread: profile.cpuThreads,
      num_predict: 256,
    });
    expect(capturedBody.keep_alive).toBe(profile.recommendedKeepAlive);
    expect(capturedBody.tools).toHaveLength(1);
    expect(result.toolCalls?.[0].function.name).toBe("workspace_list_files");
    expect(JSON.parse(result.toolCalls?.[0].function.arguments || "{}")).toEqual({ path: "." });
    expect(result.usage.totalTokens).toBe(15);
  });

  it("never sends coding or development workloads to opted-in hosted free APIs", async () => {
    const requests: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      requests.push(url);
      if (url.endsWith("/api/chat")) return nativeReply();
      throw new Error("Hosted provider must not receive a coding prompt: " + url);
    }));
    const instance = client({
      openrouterApiKey: "test-openrouter-key",
      openrouterQuotaDbPath: tempDb("openrouter"),
      groqApiKey: "test-groq-key",
      groqFreeEnabled: true,
      groqQuotaDbPath: tempDb("groq"),
    });
    const result = await instance.chat([{ role: "user", content: "Review this private source code." }], { workload: "coding" });
    expect(result.model).toBe("qwen2.5:3b");
    expect(requests).toEqual(["http://localhost:11434/api/chat"]);
  });

  it("uses an opted-in free provider for an explicitly supported research workload", async () => {
    const requests: Array<{ url: string; body: any }> = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      requests.push({ url, body });
      if (url.includes("api.groq.com")) return openAiReply("openai/gpt-oss-20b");
      if (url.endsWith("/api/chat")) return nativeReply();
      throw new Error("Unexpected provider request " + url);
    }));
    const instance = client({
      groqApiKey: "test-groq-key",
      groqFreeEnabled: true,
      groqQuotaDbPath: tempDb("groq"),
    });
    const result = await instance.chat([{ role: "user", content: "Summarize public research." }], { workload: "research" });
    expect(result.message.content).toBe("remote research answer");
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(requests[0].body.model).toBe("openai/gpt-oss-20b");
  });
});
