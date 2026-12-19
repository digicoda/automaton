import { describe, expect, it } from "vitest";
import {
  assessJobSkillFitWithAI, assessSkillWithAI, createSkill, deleteSkill, getSkill, listSkills, matchJobToSkills, parseAiJobSkillAssessment,
  parseSkillAssessment, saveSkill, updateSkill,
} from "./skills.js";
import type { InferenceClient } from "../types.js";
import type { ResearchRecord } from "../research/types.js";

class MemoryStore {
  private values = new Map<string, string>();
  getKV(key: string) { return this.values.get(key); }
  setKV(key: string, value: string) { this.values.set(key, value); }
  deleteKV(key: string) { this.values.delete(key); }
}
const skill = () => createSkill({
  name: "WordPress", category: "wordpress", description: "Build and maintain WordPress sites.",
  level: "working", enabled: true, tags: ["wordpress", "elementor", "website"],
}, new Date("2026-12-01T00:00:00.000Z"));
const job = {
  recordId: "job-1", recordType: "job", title: "WordPress developer",
  summary: "Maintain WordPress and Elementor websites", roleOrCategory: "WordPress",
  industry: "Web development",
} as ResearchRecord;

describe("custom skills registry", () => {
  it("creates, persists, updates, disables and deletes owner skills", () => {
    const db = new MemoryStore();
    const created = skill();
    saveSkill(db, created);
    expect(getSkill(db, "wordpress")?.level).toBe("working");
    expect(updateSkill(db, "wordpress", { level: "proficient" }).level).toBe("proficient");
    expect(listSkills(db)).toHaveLength(1);
    updateSkill(db, "wordpress", { enabled: false });
    expect(listSkills(db)).toHaveLength(0);
    expect(listSkills(db, true)).toHaveLength(1);
    expect(deleteSkill(db, "wordpress")).toBe(true);
    expect(getSkill(db, "wordpress")).toBeNull();
  });

  it("rejects invalid category, unbounded tags and renaming that changes the stable ID", () => {
    const db = new MemoryStore();
    const created = skill();
    saveSkill(db, created);
    expect(() => createSkill({ ...created, category: "unknown" as never })).toThrow();
    expect(() => createSkill({ ...created, tags: Array.from({ length: 31 }, (_, i) => String(i)) })).toThrow();
    expect(() => updateSkill(db, "wordpress", { name: "Magento" })).toThrow();
  });
});

describe("AI skill intelligence", () => {
  it("validates AI assessments and requires a human review", () => {
    const assessment = parseSkillAssessment(JSON.stringify({
      aiAssistability: "high", learningDepth: "foundations", rationale: "AI can assist routine setup.",
      aiAssistableTasks: ["Draft page layout"], humanCriticalTasks: ["Verify security and accessibility"],
      prerequisites: ["HTML basics"], suggestedPractice: ["Build a small test site"],
      suitableJobSignals: ["WordPress content updates"], limitations: ["Review every generated change"],
      confidence: "medium", requiresHumanReview: true,
    }), "WordPress");
    expect(assessment.learningDepth).toBe("foundations");
    expect(assessment.requiresHumanReview).toBe(true);
    const beginner = parseSkillAssessment(JSON.stringify({
      aiAssistability: "high", learningDepth: "none", rationale: "AI does the work.",
      aiAssistableTasks: ["Draft"], humanCriticalTasks: ["Review"], prerequisites: [],
      suggestedPractice: ["Practice"], suitableJobSignals: ["Basic tasks"], limitations: [],
      confidence: "medium", requiresHumanReview: true,
    }), "WordPress", "basic");
    expect(beginner.learningDepth).toBe("foundations");
    expect(beginner.limitations.some((item) => item.includes("Safety guard"))).toBe(true);
    expect(() => parseSkillAssessment('{"aiAssistability":"high"}', "WordPress")).toThrow();
  });

  it("compares job requirements with the owner skill registry and validates AI gaps", () => {
    const assessment = parseAiJobSkillAssessment(JSON.stringify({
      requiredSkills: ["WordPress", "Accessibility"], matchedOwnerSkills: ["WordPress"],
      learningGaps: ["Accessibility"], aiAssistableGaps: ["Accessibility"],
      humanCriticalGaps: ["Accessibility review"], recommendedNextSteps: ["Learn accessibility foundations"],
      fitBand: "partial", confidence: "medium", limitations: ["Human review required"], requiresHumanReview: true,
    }), "job-1", [skill()]);
    expect(assessment.matchedOwnerSkills).toEqual(["WordPress"]);
    expect(assessment.aiAssistableGaps).toEqual(["Accessibility"]);
    expect(() => parseAiJobSkillAssessment(JSON.stringify({
      requiredSkills: ["WordPress"], matchedOwnerSkills: ["Fake skill"], learningGaps: [],
      aiAssistableGaps: ["Fake skill"], humanCriticalGaps: [], recommendedNextSteps: [],
      fitBand: "strong", confidence: "high", limitations: [], requiresHumanReview: true,
    }), "job-1", [skill()])).toThrow();
  });

  it("forces local-only workload for AI assessment", async () => {
    let captured: unknown;
    let calls = 0;
    const inference = {
      chat: async (_messages: unknown, options: unknown) => {
        captured = options;
        calls++;
        return { message: { content: JSON.stringify(calls === 1 ? {
          aiAssistability: "medium", learningDepth: "working_knowledge", rationale: "AI helps with drafts.",
          aiAssistableTasks: ["Draft"], humanCriticalTasks: ["Review"], prerequisites: ["Basics"],
          suggestedPractice: ["Practice"], suitableJobSignals: ["Content work"], limitations: ["Human QA"],
          confidence: "medium", requiresHumanReview: true,
        } : {
          requiredSkills: ["WordPress"], matchedOwnerSkills: ["WordPress"], learningGaps: [],
          aiAssistableGaps: [], humanCriticalGaps: ["Security review"], recommendedNextSteps: ["Practice"],
          fitBand: "partial", confidence: "medium", limitations: ["Human QA"], requiresHumanReview: true,
        }) } };
      },
    } as unknown as InferenceClient;
    const result = await assessSkillWithAI(inference, skill());
    expect(result.skillName).toBe("WordPress");
    expect(captured).toMatchObject({ workload: "coding" });
    const jobAssessment = await assessJobSkillFitWithAI(inference, job, [skill()]);
    expect(jobAssessment.jobId).toBe("job-1");
    expect(captured).toMatchObject({ workload: "coding" });
    expect(calls).toBe(2);
  });
});

describe("job-to-skill shortlist", () => {
  it("matches configured skill tags without claiming qualification", () => {
    const fit = matchJobToSkills(job, [skill()]);
    expect(fit.matchedSkills).toContain("WordPress");
    expect(fit.fitBand).toBe("unknown");
    expect(fit.extractedSkills.some((item) => item.skill === "WordPress" && item.strength === "mentioned")).toBe(true);
    expect(fit.limitations.some((item) => item.includes("phrase extraction"))).toBe(true);
  });

  it("extracts explicit requirements and distinguishes them from mentions", () => {
    const detailed = { ...job, summary: "Experience with WordPress is required. Python is mentioned as a plus." } as ResearchRecord;
    const fit = matchJobToSkills(detailed, [skill()]);
    expect(fit.extractedSkills.find((item) => item.skill === "WordPress")?.strength).toBe("explicit");
    expect(fit.extractedSkills.find((item) => item.skill === "Python")?.strength).toBe("mentioned");
    expect(fit.missingSkills).toEqual([]); // mentions are not treated as mandatory gaps
  });

  it("does not match short skill tags inside unrelated words", () => {
    const aiSkill = createSkill({
      name: "AI", category: "ai_tools", description: "AI tools",
      level: "basic", enabled: true, tags: ["ai"],
    });
    const unrelated = { ...job, title: "Maintain a website", summary: "Routine maintenance" } as ResearchRecord;
    expect(matchJobToSkills(unrelated, [aiSkill]).matchedSkills).toEqual([]);
  });

  it("does not mark unknown missing skills as AI-assistable", () => {
    const unstarted = createSkill({
      name: "Magento", category: "ecommerce", description: "Magento storefront operations.",
      level: "not_started", enabled: true, tags: ["magento"],
    });
    const fit = matchJobToSkills(job, [unstarted]);
    expect(fit.aiAssistableGaps).toEqual([]);
    expect(fit.missingSkills).toEqual([]);
    expect(fit.unmatchedOwnerSkills).toContain("Magento");
    expect(fit.humanLearningGaps).toEqual([]);
  });
});
