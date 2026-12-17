import { describe, expect, it } from "vitest";
import { getOllamaRuntimeProfile } from "./ollama-runtime-profile.js";

describe("Ollama memory-aware runtime recommendations", () => {
  it("uses conservative settings for an 8 GB class machine", () => {
    expect(getOllamaRuntimeProfile(8 * 1024 ** 3, 8)).toMatchObject({
      memoryClass: "low",
      cpuThreads: 4,
      recommendedContextTokens: 2048,
      recommendedBatchSize: 64,
    });
  });

  it("uses balanced settings for a 16 GB class machine", () => {
    expect(getOllamaRuntimeProfile(16 * 1024 ** 3, 12)).toMatchObject({
      memoryClass: "standard",
      cpuThreads: 6,
      recommendedContextTokens: 4096,
    });
  });

  it("uses a larger profile on high-memory systems", () => {
    expect(getOllamaRuntimeProfile(32 * 1024 ** 3, 16)).toMatchObject({
      memoryClass: "high",
      cpuThreads: 8,
      recommendedContextTokens: 8192,
    });
  });

  it("rejects invalid memory and CPU inputs", () => {
    expect(() => getOllamaRuntimeProfile(0, 4)).toThrow(/memory/);
    expect(() => getOllamaRuntimeProfile(8 * 1024 ** 3, 0)).toThrow(/CPU/);
  });
});
