import { describe, expect, it } from "vitest";
import { createDisabledConwayClient } from "./disabled-client.js";

describe("disabled Conway client", () => {
  it("rejects remote operations in local-only mode", async () => {
    const client = createDisabledConwayClient();
    await expect(client.getCreditsBalance()).rejects.toThrow(/disabled in local-only mode/);
    await expect(client.createSandbox({ name: "must-not-create" })).rejects.toThrow(/disabled in local-only mode/);
  });

  it("keeps scoped clients disabled", async () => {
    const client = createDisabledConwayClient();
    const scoped = client.createScopedClient("sandbox-id");
    await expect(scoped.listSandboxes()).rejects.toThrow(/disabled in local-only mode/);
  });
});
