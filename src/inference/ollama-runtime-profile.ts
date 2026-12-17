import os from "node:os";

export type OllamaMemoryClass = "low" | "standard" | "high";

export interface OllamaRuntimeProfile {
  memoryClass: OllamaMemoryClass;
  totalMemoryGb: number;
  cpuThreads: number;
  recommendedContextTokens: number;
  recommendedBatchSize: number;
  recommendedKeepAlive: string;
}

/**
 * Conservative recommendations only. The current OpenAI-compatible Ollama
 * transport does not expose every native /api/chat runtime option, so this
 * helper never silently changes model parameters.
 */
export function getOllamaRuntimeProfile(
  totalMemoryBytes = os.totalmem(),
  cpuCount = os.cpus().length,
): OllamaRuntimeProfile {
  if (!Number.isFinite(totalMemoryBytes) || totalMemoryBytes <= 0) {
    throw new Error("Total system memory must be a positive finite number.");
  }
  if (!Number.isSafeInteger(cpuCount) || cpuCount < 1) {
    throw new Error("CPU thread count must be a positive integer.");
  }
  const totalMemoryGb = Math.round((totalMemoryBytes / (1024 ** 3)) * 10) / 10;
  if (totalMemoryBytes <= 8 * 1024 ** 3) {
    return {
      memoryClass: "low",
      totalMemoryGb,
      cpuThreads: Math.min(cpuCount, 4),
      recommendedContextTokens: 2048,
      recommendedBatchSize: 64,
      recommendedKeepAlive: "2m",
    };
  }
  if (totalMemoryBytes <= 16 * 1024 ** 3) {
    return {
      memoryClass: "standard",
      totalMemoryGb,
      cpuThreads: Math.min(cpuCount, 6),
      recommendedContextTokens: 4096,
      recommendedBatchSize: 128,
      recommendedKeepAlive: "5m",
    };
  }
  return {
    memoryClass: "high",
    totalMemoryGb,
    cpuThreads: Math.min(cpuCount, 8),
    recommendedContextTokens: 8192,
    recommendedBatchSize: 256,
    recommendedKeepAlive: "10m",
  };
}
