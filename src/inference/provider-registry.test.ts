import { afterEach, describe, expect, it } from "vitest";
import { ProviderRegistry, type ProviderConfig } from "./provider-registry.js";

const localProvider: ProviderConfig = {
  id: "local",
  name: "Local Ollama",
  baseUrl: "http://localhost:11434/v1",
  apiKeyEnvVar: "LOCAL_API_KEY",
  models: [{
    id: "qwen2.5:3b",
    tier: "fast",
    contextWindow: 32768,
    maxOutputTokens: 4096,
    costPerInputToken: 0,
    costPerOutputToken: 0,
    supportsTools: true,
    supportsVision: false,
    supportsStreaming: true,
  }],
  maxRequestsPerMinute: 100,
  maxTokensPerMinute: 100000,
  priority: 1,
  enabled: true,
};

const remoteProvider: ProviderConfig = {
  id: "openai",
  name: "OpenAI",
  baseUrl: "https://api.openai.com/v1",
  apiKeyEnvVar: "OPENAI_API_KEY",
  models: [{
    id: "gpt-4.1-mini",
    tier: "fast",
    contextWindow: 128000,
    maxOutputTokens: 8192,
    costPerInputToken: 0.4,
    costPerOutputToken: 1.6,
    supportsTools: true,
    supportsVision: true,
    supportsStreaming: true,
  }],
  maxRequestsPerMinute: 100,
  maxTokensPerMinute: 100000,
  priority: 2,
  enabled: true,
};

afterEach(() => {
  delete process.env.AUTOMATON_ALLOW_PAID_INFERENCE;
  delete process.env.AUTOMATON_APPROVE_PAID_INFERENCE;
});

describe("ProviderRegistry paid-provider safety", () => {
  it("keeps remote providers out of routing by default", () => {
    const registry = new ProviderRegistry([localProvider, remoteProvider]);
    expect(registry.resolveCandidates("fast").map((candidate) => candidate.provider.id))
      .toEqual(["local"]);
  });

  it("requires both persistent enablement and per-run approval for remote providers", () => {
    process.env.AUTOMATON_ALLOW_PAID_INFERENCE = "1";
    const registryWithoutRunApproval = new ProviderRegistry([localProvider, remoteProvider]);
    expect(registryWithoutRunApproval.resolveCandidates("fast").map((candidate) => candidate.provider.id))
      .toEqual(["local"]);

    process.env.AUTOMATON_APPROVE_PAID_INFERENCE = "1";
    const registryWithApproval = new ProviderRegistry([localProvider, remoteProvider]);
    expect(registryWithApproval.resolveCandidates("fast").map((candidate) => candidate.provider.id))
      .toEqual(["local", "openai"]);
  });
});
