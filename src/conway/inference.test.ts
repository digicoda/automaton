import { describe, expect, it } from "vitest";
import { resolveInferenceBackend } from "./inference.js";

describe("local-first inference backend resolution", () => {
  it("routes a registered Ollama model to the local endpoint", () => {
    expect(resolveInferenceBackend("qwen2.5:3b", {
      ollamaBaseUrl: "http://localhost:11434",
      getModelProvider: () => "ollama",
    })).toBe("ollama");
  });

  it("rejects unknown registry models instead of silently using Conway", () => {
    expect(() => resolveInferenceBackend("unknown-model", {
      ollamaBaseUrl: "http://localhost:11434",
      getModelProvider: () => undefined,
    })).toThrow(/Refusing implicit paid fallback/);
  });

  it("blocks a paid provider unless explicitly approved for this run", () => {
    expect(() => resolveInferenceBackend("gpt-4.1", {
      openaiApiKey: "test-key",
      getModelProvider: () => "openai",
    })).toThrow(/explicit owner enablement and per-run approval/);
  });

  it("allows a configured paid provider only when the caller passes approval", () => {
    expect(resolveInferenceBackend("gpt-4.1", {
      openaiApiKey: "test-key",
      getModelProvider: () => "openai",
      allowPaidProviders: true,
    })).toBe("openai");
  });

  it("rejects a selected remote provider when its credential is missing", () => {
    expect(() => resolveInferenceBackend("gpt-4.1", {
      getModelProvider: () => "openai",
      allowPaidProviders: true,
    })).toThrow(/no API key is configured/);
  });

  it("does not silently enable Conway inference even when generic paid approval is present", () => {
    expect(() => resolveInferenceBackend("conway-model", {
      getModelProvider: () => "conway",
      allowPaidProviders: true,
    })).toThrow(/Conway inference is disabled/);
  });
});
