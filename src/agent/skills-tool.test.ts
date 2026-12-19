import { describe, expect, it } from "vitest";
import { createBuiltinTools } from "./tools.js";
import type { ToolContext } from "../types.js";

class MemoryStore {
  private values = new Map<string, string>();
  getKV(key: string) { return this.values.get(key); }
  setKV(key: string, value: string) { this.values.set(key, value); }
  deleteKV(key: string) { this.values.delete(key); }
}

describe("manage_digicoda_skills tool", () => {
  it("is registered and allows owner-controlled add/list/update/remove", async () => {
    const tool = createBuiltinTools("test").find((item) => item.name === "manage_digicoda_skills");
    expect(tool).toBeDefined();
    expect(tool?.category).toBe("skills");
    const db = new MemoryStore();
    const context = { db, inference: { chat: async () => { throw new Error("unexpected inference call"); } } } as unknown as ToolContext;
    const added = await tool!.execute({
      action: "add", name: "WordPress", category: "wordpress",
      description: "Build WordPress sites", level: "basic", tags: ["wordpress", "elementor"],
    }, context);
    expect(added).toContain('"saved":true');
    expect(await tool!.execute({ action: "list" }, context)).toContain("WordPress");
    expect(await tool!.execute({ action: "update", skill_id: "wordpress", level: "working" }, context)).toContain('"updated":true');
    expect(await tool!.execute({ action: "remove", skill_id: "wordpress" }, context)).toContain('"removed":true');
  });

  it("keeps AI assessment local and does not require external integrations", async () => {
    const tool = createBuiltinTools("test").find((item) => item.name === "manage_digicoda_skills")!;
    const db = new MemoryStore();
    let options: unknown;
    const context = {
      db,
      inference: { chat: async (_messages: unknown, opts: unknown) => {
        options = opts;
        return { message: { content: JSON.stringify({
          aiAssistability: "high", learningDepth: "foundations", rationale: "AI can assist routine work.",
          aiAssistableTasks: ["Draft content"], humanCriticalTasks: ["Review accuracy"],
          prerequisites: ["Basics"], suggestedPractice: ["Build a demo"], suitableJobSignals: ["Content support"],
          limitations: ["Human review"], confidence: "medium", requiresHumanReview: true,
        }) } };
      } },
    } as unknown as ToolContext;
    await tool.execute({ action: "add", name: "Content Writing", category: "content", description: "Write content", level: "basic", tags: ["content"] }, context);
    const result = await tool.execute({ action: "assess_skill", skill_id: "content-writing" }, context);
    expect(result).toContain("foundations");
    expect(options).toMatchObject({ workload: "coding" });
  });
});
