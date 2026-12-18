import { describe, expect, it, vi } from "vitest";
import { assertLocalOllamaUrl, checkOllamaModel } from "./ollama-health.js";

describe("Ollama startup health", () => {
  it("accepts loopback endpoints and rejects remote hosts in local mode", () => {
    expect(() => assertLocalOllamaUrl("http://localhost:11434")).not.toThrow();
    expect(() => assertLocalOllamaUrl("http://127.0.0.1:11434")).not.toThrow();
    expect(() => assertLocalOllamaUrl("http://192.168.1.10:11434")).toThrow(/prompts leaving the machine/);
    expect(() => assertLocalOllamaUrl("https://ollama.example.com")).toThrow(/prompts leaving the machine/);
  });

  it("confirms the configured model exists on the local daemon", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      models: [{ name: "qwen2.5:3b" }, { name: "llama3.2:3b" }],
    }), { status: 200 }));
    const result = await checkOllamaModel("http://localhost:11434/", "qwen2.5:3b", 1000, fetcher);
    expect(result.model).toBe("qwen2.5:3b");
    expect(result.availableModels).toContain("llama3.2:3b");
    expect(fetcher).toHaveBeenCalledWith("http://localhost:11434/api/tags", expect.objectContaining({ method: "GET" }));
  });

  it("gives an actionable pull command when the model is missing", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ models: [] }), { status: 200 }));
    await expect(checkOllamaModel("http://localhost:11434", "qwen2.5:3b", 1000, fetcher))
      .rejects.toThrow("ollama pull qwen2.5:3b");
  });

  it("reports daemon connection failures clearly", async () => {
    const fetcher = vi.fn(async () => { throw new TypeError("fetch failed"); });
    await expect(checkOllamaModel("http://localhost:11434", "qwen2.5:3b", 1000, fetcher))
      .rejects.toThrow(/Start the Ollama service/);
  });
});
