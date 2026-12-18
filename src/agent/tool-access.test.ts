import { describe, expect, it } from "vitest";
import { isToolAllowedInRuntime } from "./tool-access.js";

describe("runtime tool access policy", () => {
  it("always blocks financial, transfer, x402, replication and self-modification tools", () => {
    for (const category of ["financial", "transfer", "x402", "replication", "self_mod"] as const) {
      expect(isToolAllowedInRuntime(category, false, true)).toBe(false);
      expect(isToolAllowedInRuntime(category, true, false)).toBe(false);
    }
  });

  it("blocks remote infrastructure tools in local-only mode", () => {
    for (const category of ["conway", "vm", "git", "registry", "orchestration"] as const) {
      expect(isToolAllowedInRuntime(category, true, true)).toBe(false);
      expect(isToolAllowedInRuntime(category, true, false)).toBe(false);
    }
  });

  it("requires both the one-run gate and exact per-tool approval for remote actions", () => {
    expect(isToolAllowedInRuntime("conway", false, false, "read_remote_state", new Set(["read_remote_state"]))).toBe(false);
    expect(isToolAllowedInRuntime("conway", false, true, "read_remote_state")).toBe(false);
    expect(isToolAllowedInRuntime("conway", false, true, "read_remote_state", new Set(["another_tool"]))).toBe(false);
    expect(isToolAllowedInRuntime("conway", false, true, "read_remote_state", new Set(["read_remote_state"]))).toBe(true);
  });

  it("blocks skill installation and mutation until separately approved", () => {
    expect(isToolAllowedInRuntime("skills", true, false, "install_skill")).toBe(false);
    expect(isToolAllowedInRuntime("skills", true, false, "create_skill")).toBe(false);
    expect(isToolAllowedInRuntime("skills", true, false, "remove_skill")).toBe(false);
    expect(isToolAllowedInRuntime("skills", true, false, "install_skill_from_git")).toBe(false);
    expect(isToolAllowedInRuntime("skills", true, false, "install_skill_from_url")).toBe(false);
    expect(isToolAllowedInRuntime("skills", true, false, "list_skills")).toBe(true);
  });

  it("always blocks purchases, wallet transfers and external outreach", () => {
    for (const name of ["topup_credits", "transfer_credits", "x402_fetch", "register_domain", "manage_dns", "send_message", "git_push"]) {
      expect(isToolAllowedInRuntime("conway", false, true, name)).toBe(false);
    }
  });

  it("requires exact per-tool approval for social side effects", () => {
    expect(isToolAllowedInRuntime("social", true, true, "publish_post", new Set(["publish_post"]))).toBe(false);
    expect(isToolAllowedInRuntime("social", false, false, "publish_post", new Set(["publish_post"]))).toBe(false);
    expect(isToolAllowedInRuntime("social", false, true, "publish_post")).toBe(false);
    expect(isToolAllowedInRuntime("social", false, true, "publish_post", new Set(["publish_post"]))).toBe(true);
  });

  it("denies unknown categories by default", () => {
    expect(isToolAllowedInRuntime("unknown" as never, false, true)).toBe(false);
  });

  it("keeps local memory and read-only skill tools available", () => {
    expect(isToolAllowedInRuntime("memory", true, false)).toBe(true);
    expect(isToolAllowedInRuntime("skills", true, false)).toBe(true);
  });
});
