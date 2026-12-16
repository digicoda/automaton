import { describe, expect, it } from "vitest";
import { DEFAULT_MODEL_STRATEGY_CONFIG, STATIC_MODEL_BASELINE } from "./types.js";

describe("local-first model defaults", () => {
  it("uses the local Qwen model for every default inference tier", () => {
    expect(DEFAULT_MODEL_STRATEGY_CONFIG.inferenceModel).toBe("qwen2.5:3b");
    expect(DEFAULT_MODEL_STRATEGY_CONFIG.lowComputeModel).toBe("qwen2.5:3b");
    expect(DEFAULT_MODEL_STRATEGY_CONFIG.criticalModel).toBe("qwen2.5:3b");
    expect(DEFAULT_MODEL_STRATEGY_CONFIG.enableModelFallback).toBe(false);
  });

  it("registers Qwen as enabled local Ollama and keeps paid models disabled", () => {
    const qwen = STATIC_MODEL_BASELINE.find((model) => model.modelId === "qwen2.5:3b");
    expect(qwen?.provider).toBe("ollama");
    expect(qwen?.enabled).toBe(true);
    expect(qwen?.costPer1kInput).toBe(0);
    expect(qwen?.costPer1kOutput).toBe(0);
    expect(STATIC_MODEL_BASELINE.filter((model) => model.provider !== "ollama")
      .every((model) => model.enabled === false)).toBe(true);
  });
});
