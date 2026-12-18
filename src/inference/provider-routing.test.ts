import { describe, expect, it } from "vitest";
import { selectProvider, type ProviderCandidate } from "./provider-routing.js";

const base: ProviderCandidate[] = [
  { id: "ollama-local", tier: "ollama", enabled: true, supports: ["general", "coding", "content_writing"] },
  { id: "free-llm", tier: "free_api", enabled: true, supports: ["general", "coding"], remainingFreeCredits: 100 },
  { id: "paid-llm", tier: "paid_api", enabled: true, supports: ["general", "coding"], ownerEnabled: true, ownerApprovedForThisRun: true, estimatedCostCents: 5, dailyBudgetRemainingCents: 100 },
];

describe("selectProvider", () => {
  it("prefers a configured free API with known positive quota", () => {
    expect(selectProvider("coding", base)?.providerId).toBe("free-llm");
  });

  it("uses Ollama when free API quota is exhausted", () => {
    const candidates = base.map((p) => p.id === "free-llm" ? { ...p, remainingFreeCredits: 0 } : p);
    expect(selectProvider("coding", candidates)?.providerId).toBe("ollama-local");
  });

  it("never selects paid APIs without per-run owner approval", () => {
    const candidates = base
      .filter((p) => p.tier !== "free_api" && p.tier !== "ollama")
      .map((p) => ({ ...p, ownerApprovedForThisRun: false }));
    expect(selectProvider("coding", candidates)).toBeNull();
  });

  it("requires a known budget and enough remaining budget for paid use", () => {
    const paid = base.filter((p) => p.tier === "paid_api");
    const overBudget = paid.map((p) => ({ ...p, dailyBudgetRemainingCents: 0 }));
    expect(selectProvider("coding", overBudget)).toBeNull();
  });

  it("does not treat unknown free quota as free", () => {
    const candidates = base.map((p) => p.id === "free-llm" ? { ...p, remainingFreeCredits: undefined } : p);
    expect(selectProvider("coding", candidates)?.providerId).toBe("ollama-local");
  });

  it("does not select disabled free providers", () => {
    const candidates = base.map((p) => p.id === "free-llm" ? { ...p, enabled: false } : p);
    expect(selectProvider("coding", candidates)?.providerId).toBe("ollama-local");
  });

  it("does not use a paid provider when an eligible local provider exists", () => {
    const candidates = base.filter((p) => p.tier !== "free_api");
    expect(selectProvider("coding", candidates)?.providerId).toBe("ollama-local");
  });

  it("does not infer workload support from a generic capability", () => {
    const candidates: ProviderCandidate[] = [
      { id: "generic-free", tier: "free_api", enabled: true, supports: ["general"], remainingFreeCredits: 20 },
      { id: "local", tier: "ollama", enabled: true, supports: ["coding", "development", "general"] },
    ];
    expect(selectProvider("coding", candidates)?.providerId).toBe("local");
  });

  it("keeps hosted providers out of coding and development workloads unless explicitly declared", () => {
    const candidates: ProviderCandidate[] = [
      { id: "hosted", tier: "free_api", enabled: true, supports: ["general", "research"], remainingFreeCredits: 20 },
      { id: "local", tier: "ollama", enabled: true, supports: ["coding", "development", "general"] },
    ];
    expect(selectProvider("development", candidates)?.providerId).toBe("local");
    expect(selectProvider("research", candidates)?.providerId).toBe("hosted");
  });

  it("returns null if no eligible provider exists", () => {
    expect(selectProvider("job_search", [])).toBeNull();
  });
});
