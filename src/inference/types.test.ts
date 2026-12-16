import { describe, expect, it } from "vitest";
import { DEFAULT_MODEL_STRATEGY_CONFIG, STATIC_MODEL_BASELINE } from "./types.js";

describe("local-first model defaults", () => {
  it("uses the local Qwen model for every default inference tier", () => {
    expect(DEFAULT_MODEL_STRATEGY_CONFIG.inferenceModel).toBe("qwen2.5:3b");
    expect(DEFAULT_MODEL_STRATEGY_CONFIG.lowComputeModel).toBe("qwen2.5:3b");
    expect(DEFAULT_MODEL_STRATEGY_CONFIG.criticalModel).toBe("qwen2.5:3b");
    expect(DEFAULT_MODEL_STRATEGY_CONFIG.enableModelFallback).toBe(false);
  });

  it("does not enable paid static models by default", () => {
    expect(STATIC_MODEL_BASELINE.length).toBeGreaterThan(0);
    expect(STATIC_MODEL_BASELINE.every((model) => model.enabled === false)).toBe(true);
  });
});
