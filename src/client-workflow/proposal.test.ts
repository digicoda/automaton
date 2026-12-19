import { describe, expect, it } from "vitest";
import { createProposalDraft, planProjectTasks } from "./proposal.js";
import type { QualifiedLead } from "./lead.js";

const lead = {
  id: "lead-1", sourceRecordId: "lead-1", organization: "Example Ltd", title: "Website request",
  sourceUrl: "https://example.com/request", sourceId: "test", sourceName: "Test", retrievedAt: "2026-12-01T00:00:00.000Z",
  matchedServices: ["wordpress"], verification: "partially_verified", evidence: [],
  assessment: { score: 30, band: "low", reasons: [], limitations: [] }, limitations: [],
} as unknown as QualifiedLead;

const input = {
  lead, service: "WordPress repair", objective: "Repair the agreed website issues.",
  scope: ["Inspect and fix agreed defects"], deliverables: ["Change log", "QA report"],
  milestones: [
    { name: "Audit", acceptanceCriteria: ["Findings documented"] },
    { name: "Fixes", acceptanceCriteria: ["Agreed defects fixed"] },
  ],
  exclusions: ["Hosting fees"], assumptions: ["Owner provides authorized access"],
};

describe("proposal drafts", () => {
  it("creates an unsent draft with no invented price", () => {
    const draft = createProposalDraft(input, new Date("2026-12-01T00:00:00.000Z"));
    expect(draft.status).toBe("draft");
    expect(draft.price).toBeNull();
    expect(draft.ownerReviewRequired).toBe(true);
    expect(draft.limitations[0]).toContain("no proposal has been sent");
  });

  it("rejects proposals without scope or deliverables", () => {
    expect(() => createProposalDraft({ ...input, scope: [] })).toThrow();
    expect(() => createProposalDraft({ ...input, deliverables: [] })).toThrow();
  });

  it("rejects invalid milestone acceptance criteria and price", () => {
    expect(() => createProposalDraft({ ...input, milestones: [{ name: "Audit", acceptanceCriteria: [] }] })).toThrow();
    expect(() => createProposalDraft({ ...input, price: { amount: -1, currency: "PKR", paymentTerms: "advance" } })).toThrow();
  });

  it("creates a sequential project plan with final QA", () => {
    const tasks = planProjectTasks(createProposalDraft(input));
    expect(tasks.map((task) => task.id)).toEqual(["task-1", "task-2", "task-final-qa"]);
    expect(tasks[1].dependsOn).toEqual(["task-1"]);
    expect(tasks[2].dependsOn).toEqual(["task-2"]);
  });
});
