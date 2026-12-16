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

  it("requires explicit one-run approval for remote infrastructure actions", () => {
    expect(isToolAllowedInRuntime("conway", false, false)).toBe(false);
    expect(isToolAllowedInRuntime("conway", false, true)).toBe(true);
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

  it("requires remote approval for social side effects", () => {
    expect(isToolAllowedInRuntime("social", true, true)).toBe(false);
    expect(isToolAllowedInRuntime("social", false, false)).toBe(false);
    expect(isToolAllowedInRuntime("social", false, true)).toBe(true);
  });

  it("denies unknown categories by default", () => {
    expect(isToolAllowedInRuntime("unknown" as never, false, true)).toBe(false);
  });

  it("keeps local memory and read-only skill tools available", () => {
    expect(isToolAllowedInRuntime("memory", true, false)).toBe(true);
    expect(isToolAllowedInRuntime("skills", true, false)).toBe(true);
  });
});
