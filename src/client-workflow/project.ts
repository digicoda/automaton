import { ulid } from "ulid";
import type { ProposalDraft, ProjectTask } from "./proposal.js";
import { consumeApproval, type ApprovalKVStore } from "./approval.js";
import type { QaReadinessSummary } from "./qa.js";

export type ProjectTaskStatus = "planned" | "in_progress" | "blocked" | "completed" | "cancelled";
export type ProjectStatus = "active" | "on_hold" | "completed" | "cancelled";

export interface ManagedProjectTask extends Omit<ProjectTask, "status"> {
  status: ProjectTaskStatus;
  updatedAt: string;
  blocker: string | null;
}
export interface ManagedProject {
  id: string;
  proposalId: string;
  leadId: string;
  name: string;
  status: ProjectStatus;
  tasks: ManagedProjectTask[];
  createdAt: string;
  updatedAt: string;
}
export interface ProjectKVStore {
  getKV(key: string): string | undefined;
  setKV(key: string, value: string): void;
  deleteKV(key: string): void;
}

const PREFIX = "phase4:project:";
const INDEX = "phase4:projects:index:v1";
const MAX_PROJECTS = 200;
const MAX_PROJECT_BYTES = 100_000;

/** Approval binds the full immutable proposal snapshot, not only mutable IDs. */
export function projectStartApprovalPayload(proposal: ProposalDraft): { proposal: ProposalDraft } {
  return { proposal: JSON.parse(JSON.stringify(proposal)) as ProposalDraft };
}

export function createProjectFromProposal(
  proposal: ProposalDraft,
  approvalDb: ApprovalKVStore,
  approvalRequestId: string,
  now = new Date(),
): ManagedProject {
  if (proposal.status !== "draft" || !proposal.ownerReviewRequired) {
    throw new Error("Project creation requires a valid proposal draft.");
  }
  if (proposal.milestones.length === 0 || proposal.deliverables.length === 0) {
    throw new Error("Project requires milestones and deliverables.");
  }
  const timestamp = now.toISOString();
  const tasks = buildTasks(proposal, timestamp);
  const approval = consumeApproval(approvalDb, approvalRequestId, projectStartApprovalPayload(proposal), now);
  if (!approval) throw new Error("Project start requires an approved, unexpired, exact-payload one-time owner approval.");
  return {
    id: ulid(), proposalId: proposal.id, leadId: proposal.leadId,
    name: proposal.service.slice(0, 100), status: "active", tasks,
    createdAt: timestamp, updatedAt: timestamp,
  };
}

export function saveProject(db: ProjectKVStore, project: ManagedProject): void {
  validateProject(project);
  const ids = readIndex(db);
  if (!ids.includes(project.id) && ids.length >= MAX_PROJECTS) throw new Error("Project storage limit reached.");
  const raw = JSON.stringify(project);
  if (Buffer.byteLength(raw, "utf8") > MAX_PROJECT_BYTES) throw new Error("Project record exceeds storage limit.");
  db.setKV(PREFIX + project.id, raw);
  if (!ids.includes(project.id)) db.setKV(INDEX, JSON.stringify([...ids, project.id]));
}
export function getProject(db: ProjectKVStore, id: string): ManagedProject | null {
  if (!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(id)) return null;
  const raw = db.getKV(PREFIX + id);
  if (!raw || Buffer.byteLength(raw, "utf8") > MAX_PROJECT_BYTES) return null;
  try {
    const project = JSON.parse(raw) as ManagedProject;
    validateProject(project);
    return project;
  } catch { return null; }
}
export function listProjects(db: ProjectKVStore): ManagedProject[] {
  return readIndex(db).flatMap((id) => {
    const project = getProject(db, id);
    return project ? [project] : [];
  });
}
export function deleteProject(db: ProjectKVStore, id: string): boolean {
  const ids = readIndex(db);
  if (!ids.includes(id)) return false;
  db.deleteKV(PREFIX + id);
  db.setKV(INDEX, JSON.stringify(ids.filter((item) => item !== id)));
  return true;
}

export function updateProjectTask(
  project: ManagedProject,
  taskId: string,
  status: ProjectTaskStatus,
  blocker: string | null = null,
  now = new Date(),
  qaReadiness: QaReadinessSummary | null = null,
): ManagedProject {
  const index = project.tasks.findIndex((task) => task.id === taskId);
  if (index < 0) throw new Error("Project task not found.");
  const current = project.tasks[index];
  if (current.status === "completed" || current.status === "cancelled") {
    throw new Error("Completed/cancelled tasks are terminal and cannot be silently reopened.");
  }
  if (current.status === "blocked" && status === "completed") {
    throw new Error("A blocked task must return to in_progress after the blocker is resolved before completion.");
  }
  if (status === "completed" && current.dependsOn.some((id) => project.tasks.find((task) => task.id === id)?.status !== "completed")) {
    throw new Error("Task dependencies must be completed before this task can be completed.");
  }
  if (taskId === "task-final-qa" && status === "completed" && qaReadiness?.releaseReady !== true) {
    throw new Error("Final QA cannot be completed until the QA release gate reports ready.");
  }
  if (status === "blocked" && (!blocker || blocker.trim().length < 5 || blocker.length > 300)) {
    throw new Error("Blocked tasks require a bounded explanation.");
  }
  if (status !== "blocked" && blocker !== null) throw new Error("Only blocked tasks may carry a blocker explanation.");
  const tasks = project.tasks.map((task, i) => i === index
    ? { ...task, status, blocker, updatedAt: now.toISOString() }
    : task);
  const nextStatus: ProjectStatus = tasks.every((task) => task.status === "completed")
    ? "completed"
    : tasks.some((task) => task.status === "blocked") ? "on_hold"
    : tasks.every((task) => task.status === "completed" || task.status === "cancelled") ? "cancelled" : "active";
  return { ...project, tasks, status: nextStatus, updatedAt: now.toISOString() };
}

function buildTasks(proposal: ProposalDraft, timestamp: string): ManagedProjectTask[] {
  const tasks: ManagedProjectTask[] = [];
  let previous: string[] = [];
  for (const [index, milestone] of proposal.milestones.entries()) {
    const id = `task-${index + 1}`;
    tasks.push({
      id, title: milestone.name,
      description: `Deliver milestone for proposal ${proposal.id}. Confirm scope and assumptions before work.`,
      dependsOn: [...previous], acceptanceCriteria: [...milestone.acceptanceCriteria],
      status: "planned", updatedAt: timestamp, blocker: null,
    });
    previous = [id];
  }
  tasks.push({
    id: "task-final-qa", title: "Final QA and owner acceptance",
    description: "Run the agreed checks, record defects and obtain owner acceptance before delivery.",
    dependsOn: previous,
    acceptanceCriteria: ["Agreed QA checklist is completed", "Known limitations and defects are documented", "Owner acceptance is recorded"],
    status: "planned", updatedAt: timestamp, blocker: null,
  });
  return tasks;
}
function validateProject(project: ManagedProject): void {
  if (!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(project.id) || !project.proposalId || !project.leadId ||
      !Array.isArray(project.tasks) || project.tasks.length < 1 || project.tasks.length > 50 ||
      !["active", "on_hold", "completed", "cancelled"].includes(project.status)) throw new Error("Invalid project record.");
  const ids = new Set<string>();
  for (const task of project.tasks) {
    if (!task.id || ids.has(task.id) || !["planned", "in_progress", "blocked", "completed", "cancelled"].includes(task.status)) {
      throw new Error("Invalid or duplicate project task.");
    }
    ids.add(task.id);
    if (!Array.isArray(task.dependsOn) || task.dependsOn.some((id) => id === task.id)) throw new Error("Invalid task dependency.");
    if (task.status === "blocked" && !task.blocker) throw new Error("Blocked task requires a blocker explanation.");
  }
  for (const task of project.tasks) {
    if (task.dependsOn.some((dependency) => !ids.has(dependency))) throw new Error("Project task references an unknown dependency.");
  }
  if (!Number.isFinite(Date.parse(project.createdAt)) || !Number.isFinite(Date.parse(project.updatedAt))) {
    throw new Error("Invalid project timestamps.");
  }
}
function readIndex(db: ProjectKVStore): string[] {
  try {
    const value: unknown = JSON.parse(db.getKV(INDEX) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string" && /^[0-9A-HJKMNP-TV-Z]{26}$/.test(id)).slice(0, MAX_PROJECTS) : [];
  } catch { return []; }
}
