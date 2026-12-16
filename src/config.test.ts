import { describe, expect, it } from "vitest";
import { createConfig } from "./config.js";

const base = {
  name: "DigiCoda Test",
  genesisPrompt: "Local test agent",
  creatorAddress: "0x0000000000000000000000000000000000000001",
  registeredWithConway: false,
  sandboxId: "",
  walletAddress: "0x0000000000000000000000000000000000000002",
  apiKey: "",
};

describe("local-first configuration", () => {
  it("defaults new configurations to local-only Ollama", () => {
    const config = createConfig(base);
    expect(config.localOnly).toBe(true);
    expect(config.allowPaidInference).toBe(false);
    expect(config.inferenceModel).toBe("qwen2.5:3b");
    expect(config.ollamaBaseUrl).toBe("http://localhost:11434");
    expect(config.workspaceDir).toBe("~/.automaton/workspace");
  });

  it("requires an explicit remote-mode choice", () => {
    const config = createConfig({ ...base, localOnly: false });
    expect(config.localOnly).toBe(false);
  });
});
