import { describe, expect, it } from "vitest";
import os from "node:os";
import path from "node:path";
import { createConfig, resolvePath, sanitizeConfigForPersistence } from "./config.js";
import { getAutomatonDir } from "./identity/wallet.js";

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


  it("resolves home-relative paths using the platform user directory", () => {
    expect(resolvePath("~/.automaton/state.db")).toBe(
      path.join(os.homedir(), ".automaton", "state.db"),
    );
    expect(resolvePath("relative/file.txt")).toBe("relative/file.txt");
    expect(getAutomatonDir()).toBe(path.join(os.homedir(), ".automaton"));
  });

  it("does not persist third-party provider API keys", () => {
    const config = createConfig({
      ...base,
      openaiApiKey: "sk-test-openai",
      anthropicApiKey: "sk-ant-test",
    });
    const persisted = sanitizeConfigForPersistence(config);
    expect("openaiApiKey" in persisted).toBe(false);
    expect("anthropicApiKey" in persisted).toBe(false);
  });

  it("requires an explicit remote-mode choice", () => {
    const config = createConfig({ ...base, localOnly: false });
    expect(config.localOnly).toBe(false);
  });
});
