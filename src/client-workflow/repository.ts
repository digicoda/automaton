import { ulid } from "ulid";
import type { QualifiedLead } from "./lead.js";
import type { ProposalDraft } from "./proposal.js";

export interface ClientWorkflowKVStore {
  getKV(key: string): string | undefined;
  setKV(key: string, value: string): void;
  deleteKV(key: string): void;
}

export interface WorkflowAuditEvent {
  id: string;
  entityType: "lead" | "proposal" | "project" | "approval";
  entityId: string;
  event: string;
  occurredAt: string;
  details: Record<string, string | number | boolean | null>;
}

const LEAD_INDEX = "phase4:leads:index:v1";
const PROPOSAL_INDEX = "phase4:proposals:index:v1";
const AUDIT_INDEX = "phase4:audit:index:v1";
const MAX_LEADS = 500;
const MAX_PROPOSALS = 200;
const MAX_AUDIT_EVENTS = 1_000;
const MAX_ENTITY_BYTES = 100_000;

export function saveQualifiedLead(db: ClientWorkflowKVStore, lead: QualifiedLead): void {
  validateId(lead.id);
  writeEntity(db, `phase4:lead:${lead.id}`, lead, LEAD_INDEX, MAX_LEADS);
}
export function getQualifiedLead(db: ClientWorkflowKVStore, id: string): QualifiedLead | null {
  return readEntity<QualifiedLead>(db, "phase4:lead:", id);
}
export function listQualifiedLeads(db: ClientWorkflowKVStore): QualifiedLead[] {
  return listEntities<QualifiedLead>(db, LEAD_INDEX, "phase4:lead:");
}
export function deleteQualifiedLead(db: ClientWorkflowKVStore, id: string): boolean {
  return deleteEntity(db, id, "phase4:lead:", LEAD_INDEX);
}

export function saveProposalDraft(db: ClientWorkflowKVStore, proposal: ProposalDraft): void {
  validateId(proposal.id);
  writeEntity(db, `phase4:proposal:${proposal.id}`, proposal, PROPOSAL_INDEX, MAX_PROPOSALS);
}
export function getProposalDraft(db: ClientWorkflowKVStore, id: string): ProposalDraft | null {
  return readEntity<ProposalDraft>(db, "phase4:proposal:", id);
}
export function listProposalDrafts(db: ClientWorkflowKVStore): ProposalDraft[] {
  return listEntities<ProposalDraft>(db, PROPOSAL_INDEX, "phase4:proposal:");
}

export function appendWorkflowAuditEvent(
  db: ClientWorkflowKVStore,
  input: Omit<WorkflowAuditEvent, "id" | "occurredAt">,
  now = new Date(),
): WorkflowAuditEvent {
  if (!input.entityId.trim() || input.entityId.length > 100 || !input.event.trim() || input.event.length > 100) {
    throw new Error("Audit entity ID and event must be bounded non-empty text.");
  }
  const details = Object.fromEntries(Object.entries(input.details).slice(0, 30));
  for (const [key, value] of Object.entries(details)) {
    if (key.length > 80 || (typeof value === "string" && value.length > 500)) {
      throw new Error("Audit details exceed the field bounds.");
    }
  }
  const event: WorkflowAuditEvent = { ...input, details, id: ulid(), occurredAt: now.toISOString() };
  const ids = readIds(db, AUDIT_INDEX);
  db.setKV(`phase4:audit:${event.id}`, JSON.stringify(event));
  const next = [...ids, event.id];
  while (next.length > MAX_AUDIT_EVENTS) {
    const oldest = next.shift();
    if (oldest) db.deleteKV(`phase4:audit:${oldest}`);
  }
  db.setKV(AUDIT_INDEX, JSON.stringify(next));
  return event;
}
export function listWorkflowAuditEvents(db: ClientWorkflowKVStore): WorkflowAuditEvent[] {
  return readIds(db, AUDIT_INDEX).flatMap((id) => {
    const raw = db.getKV(`phase4:audit:${id}`);
    if (!raw) return [];
    try {
      const item = JSON.parse(raw) as WorkflowAuditEvent;
      return item.id === id && typeof item.event === "string" ? [item] : [];
    } catch { return []; }
  }).reverse();
}

function writeEntity(db: ClientWorkflowKVStore, key: string, value: unknown, indexKey: string, limit: number): void {
  const serialized = JSON.stringify(value);
  if (typeof serialized !== "string") throw new Error("Workflow record is not JSON serializable.");
  if (Buffer.byteLength(serialized, "utf8") > MAX_ENTITY_BYTES) throw new Error("Workflow record exceeds the storage limit.");
  const ids = readIds(db, indexKey);
  const id = key.slice(key.lastIndexOf(":") + 1);
  if (!ids.includes(id) && ids.length >= limit) throw new Error("Workflow record limit reached.");
  db.setKV(key, serialized);
  if (!ids.includes(id)) db.setKV(indexKey, JSON.stringify([...ids, id]));
}
function readEntity<T>(db: ClientWorkflowKVStore, prefix: string, id: string): T | null {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) return null;
  const raw = db.getKV(prefix + id);
  if (!raw || Buffer.byteLength(raw, "utf8") > MAX_ENTITY_BYTES) return null;
  try { return JSON.parse(raw) as T; } catch { return null; }
}
function listEntities<T>(db: ClientWorkflowKVStore, index: string, prefix: string): T[] {
  return readIds(db, index).flatMap((id) => {
    const item = readEntity<T>(db, prefix, id);
    return item ? [item] : [];
  });
}
function deleteEntity(db: ClientWorkflowKVStore, id: string, prefix: string, index: string): boolean {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) return false;
  const ids = readIds(db, index);
  if (!ids.includes(id)) return false;
  db.deleteKV(prefix + id);
  db.setKV(index, JSON.stringify(ids.filter((item) => item !== id)));
  return true;
}
function readIds(db: ClientWorkflowKVStore, key: string): string[] {
  try {
    const value: unknown = JSON.parse(db.getKV(key) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(id)) : [];
  } catch { return []; }
}
function validateId(id: string): void {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw new Error("Invalid workflow record ID.");
}
