import { describe, expect, it } from "vitest";
import { createProjectFromProposal, deleteProject, getProject, listProjects, projectStartApprovalPayload, saveProject, updateProjectTask } from "./project.js";
import { createProposalDraft } from "./proposal.js";
import { createApprovalRequest, decideApproval } from "./approval.js";
import { buildDeliveryQaChecklist, recordQaOutcome, summarizeQaReadiness } from "./qa.js";
import type { QualifiedLead } from "./lead.js";

class MemoryStore {
  private values = new Map<string, string>();
  getKV(key: string) { return this.values.get(key); }
  setKV(key: string, value: string) { this.values.set(key, value); }
  deleteKV(key: string) { this.values.delete(key); }
}
const lead = { id: "lead-1", organization: "Example Ltd", sourceUrl: "https://example.com" } as QualifiedLead;
const proposal = createProposalDraft({
  lead, service: "WordPress", objective: "Deliver agreed improvements.",
  scope: ["Fix agreed defects"], deliverables: ["Updated site", "QA report"],
  milestones: [
    { name: "Audit", acceptanceCriteria: ["Audit completed"] },
    { name: "Implementation", acceptanceCriteria: ["Changes reviewed"] },
  ],
  exclusions: ["Hosting"], assumptions: ["Authorized access supplied"],
});

function approvedDb() {
  const db = new MemoryStore();
  const payload = projectStartApprovalPayload(proposal);
  const request = createApprovalRequest(db, "project_start", "Start owner-approved client project", payload);
  decideApproval(db, request.id, "approve", payload);
  return { db, requestId: request.id };
}

describe("managed client projects", () => {
  it("creates and persists a project from a validated proposal", () => {
    const db = new MemoryStore();
    const payload = { proposalId: proposal.id, leadId: proposal.leadId };
    const request = createApprovalRequest(db, "project_start", "Start owner-approved client project", payload);
    expect(() => createProjectFromProposal(proposal, db, request.id)).toThrow(/approved.*one-time owner approval/);
    decideApproval(db, request.id, "approve", payload);
    const project = createProjectFromProposal(proposal, db, request.id);
    expect(() => createProjectFromProposal(proposal, db, request.id)).toThrow(/one-time owner approval/);
    saveProject(db, project);
    expect(getProject(db, project.id)?.tasks).toHaveLength(3);
    expect(listProjects(db)).toHaveLength(1);
    expect(deleteProject(db, project.id)).toBe(true);
    expect(getProject(db, project.id)).toBeNull();
  });

  it("rejects a proposal changed after approval", () => {
    const db = new MemoryStore();
    const payload = projectStartApprovalPayload(proposal);
    const request = createApprovalRequest(db, "project_start", "Start owner-approved client project", payload);
    decideApproval(db, request.id, "approve", payload);
    const changed = { ...proposal, scope: ["Different unreviewed scope"] };
    expect(() => createProjectFromProposal(changed, db, request.id)).toThrow(/exact-payload/);
    expect(createProjectFromProposal(proposal, db, request.id).proposalId).toBe(proposal.id);
  });

  it("enforces task dependencies before completion", () => {
    const approved = approvedDb();
    const project = createProjectFromProposal(proposal, approved.db, approved.requestId);
    expect(() => updateProjectTask(project, "task-2", "completed")).toThrow(/dependencies/);
    const first = updateProjectTask(project, "task-1", "completed");
    const second = updateProjectTask(first, "task-2", "completed");
    expect(() => updateProjectTask(second, "task-final-qa", "completed")).toThrow(/QA release gate/);
    const checks = buildDeliveryQaChecklist(proposal, []);
    const outcomes = checks.map((check) => recordQaOutcome(
      check, "passed", `local-artifact:reports/${check.id}.json`, "Reviewed and passed",
    ));
    const qaReadiness = summarizeQaReadiness(checks, outcomes);
    expect(qaReadiness.releaseReady).toBe(true);
    const finished = updateProjectTask(second, "task-final-qa", "completed", null, new Date(), qaReadiness);
    expect(finished.status).toBe("completed");
    expect(finished.tasks.every((task) => task.status === "completed")).toBe(true);
  });

  it("requires a blocker reason and makes completed tasks terminal", () => {
    const approved = approvedDb();
    const project = createProjectFromProposal(proposal, approved.db, approved.requestId);
    expect(() => updateProjectTask(project, "task-1", "blocked")).toThrow(/explanation/);
    const blocked = updateProjectTask(project, "task-1", "blocked", "Waiting for approved staging access");
    expect(blocked.status).toBe("on_hold");
    expect(() => updateProjectTask(blocked, "task-1", "completed")).toThrow(/blocked task must return/);
    const unblocked = updateProjectTask(blocked, "task-1", "in_progress");
    const completed = updateProjectTask(updateProjectTask(unblocked, "task-1", "completed"), "task-2", "completed");
    expect(() => updateProjectTask(completed, "task-1", "in_progress")).toThrow(/terminal/);
  });
});
