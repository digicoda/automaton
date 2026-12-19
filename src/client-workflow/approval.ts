import { createHash } from "node:crypto";
import { ulid } from "ulid";

export interface ApprovalKVStore {
  getKV(key: string): string | undefined;
  setKV(key: string, value: string): void;
  deleteKV(key: string): void;
}

export type ExternalActionKind = "email_send" | "message_send" | "proposal_share" | "platform_apply" | "publish" | "purchase" | "project_start";

export interface ApprovalRequest {
  id: string;
  action: ExternalActionKind;
  summary: string;
  payloadDigest: string;
  status: "pending" | "approved" | "consumed" | "rejected" | "expired";
  createdAt: string;
  expiresAt: string;
  decidedAt: string | null;
  consumedAt: string | null;
}

const PREFIX = "phase4:approval:";
const INDEX = "phase4:approval:index:v1";
const MAX_PENDING = 100;
const DEFAULT_TTL_MS = 15 * 60_000;

/** Store a digest, not the external action payload or private client content. */
export function createApprovalRequest(
  db: ApprovalKVStore,
  action: ExternalActionKind,
  summary: string,
  exactPayload: unknown,
  now = new Date(),
): ApprovalRequest {
  if (!isAction(action)) throw new Error("Unsupported external action.");
  if (typeof summary !== "string" || summary.trim().length < 5 || summary.length > 300) {
    throw new Error("Approval summary must contain 5–300 characters.");
  }
  const ids = readIds(db);
  const pending = ids.map((id) => readRequest(db, id)).filter((item) => item?.status === "pending").length;
  if (pending >= MAX_PENDING) throw new Error("Pending approval limit reached.");
  const payloadDigest = digest(exactPayload);
  const request: ApprovalRequest = {
    id: ulid(),
    action,
    summary: summary.trim(),
    payloadDigest,
    status: "pending",
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + DEFAULT_TTL_MS).toISOString(),
    decidedAt: null,
    consumedAt: null,
  };
  db.setKV(PREFIX + request.id, JSON.stringify(request));
  db.setKV(INDEX, JSON.stringify([...ids, request.id].slice(-500)));
  return request;
}

/** Approval is bound to the exact payload digest and expires after 15 minutes. */
export function decideApproval(
  db: ApprovalKVStore,
  id: string,
  decision: "approve" | "reject",
  exactPayload: unknown,
  now = new Date(),
): ApprovalRequest | null {
  const request = readRequest(db, id);
  if (!request || request.status !== "pending") return null;
  if (Date.parse(request.expiresAt) <= now.getTime()) {
    return save(db, { ...request, status: "expired" });
  }
  if (digest(exactPayload) !== request.payloadDigest) return null;
  return save(db, {
    ...request,
    status: decision === "approve" ? "approved" : "rejected",
    decidedAt: now.toISOString(),
  });
}

/**
 * Consume once, immediately before an external action is executed by a future
 * approval-aware executor. This module does not itself send or publish anything.
 */
export function consumeApproval(
  db: ApprovalKVStore,
  id: string,
  exactPayload: unknown,
  now = new Date(),
): ApprovalRequest | null {
  const request = readRequest(db, id);
  if (!request || request.status !== "approved" || Date.parse(request.expiresAt) <= now.getTime() ||
      digest(exactPayload) !== request.payloadDigest) return null;
  return save(db, { ...request, status: "consumed", consumedAt: now.toISOString() });
}

export function getApprovalRequest(db: ApprovalKVStore, id: string): ApprovalRequest | null {
  return readRequest(db, id);
}

function save(db: ApprovalKVStore, request: ApprovalRequest): ApprovalRequest {
  db.setKV(PREFIX + request.id, JSON.stringify(request));
  return request;
}
function readRequest(db: ApprovalKVStore, id: string): ApprovalRequest | null {
  if (!/^[0-9A-Z]{26}$/.test(id)) return null;
  const raw = db.getKV(PREFIX + id);
  if (!raw) return null;
  try {
    const item = JSON.parse(raw) as ApprovalRequest;
    const validStatus = ["pending", "approved", "consumed", "rejected", "expired"].includes(item.status);
    return item.id === id && isAction(item.action) && validStatus &&
      typeof item.summary === "string" && item.summary.length >= 5 && item.summary.length <= 300 &&
      typeof item.payloadDigest === "string" && /^[a-f0-9]{64}$/.test(item.payloadDigest) &&
      Number.isFinite(Date.parse(item.createdAt)) && Number.isFinite(Date.parse(item.expiresAt)) ? item : null;
  } catch { return null; }
}
function readIds(db: ApprovalKVStore): string[] {
  try {
    const parsed: unknown = JSON.parse(db.getKV(INDEX) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string" && /^[0-9A-Z]{26}$/.test(id)) : [];
  } catch { return []; }
}
function digest(value: unknown): string {
  return createHash("sha256").update(stableStringify(value, new Set())).digest("hex");
}
function stableStringify(value: unknown, ancestors: Set<object>): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value) ?? "null";
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value) ?? "null";
  if (typeof value !== "object") throw new Error("Approval payload must contain JSON-safe values only.");
  if (ancestors.has(value)) throw new Error("Approval payload must not contain circular references.");
  ancestors.add(value);
  let result: string;
  if (Array.isArray(value)) {
    result = `[${value.map((item) => stableStringify(item, ancestors)).join(",")}]`;
  } else {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new Error("Approval payload must contain plain JSON objects only.");
    }
    const record = value as Record<string, unknown>;
    result = `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(record[key], ancestors)}`).join(",")}}`;
  }
  ancestors.delete(value);
  return result;
}

export type ApprovedActionExecutionResult<T> =
  | { status: "executed"; result: T }
  | { status: "not_approved" }
  | { status: "failed" };

/**
 * Consume the exact-payload approval before invoking an external side effect.
 * A failed executor still consumes the approval; retry requires a fresh owner approval.
 */
export async function executeApprovedAction<TPayload, TResult>(
  db: ApprovalKVStore,
  requestId: string,
  action: ExternalActionKind,
  payload: TPayload,
  executor: (approvedPayload: TPayload) => Promise<TResult> | TResult,
  now = new Date(),
): Promise<ApprovedActionExecutionResult<TResult>> {
  const request = getApprovalRequest(db, requestId);
  if (!request || request.action !== action) return { status: "not_approved" };
  let consumed: ApprovalRequest | null;
  try { consumed = consumeApproval(db, requestId, payload, now); }
  catch { return { status: "not_approved" }; }
  if (!consumed) return { status: "not_approved" };
  try {
    return { status: "executed", result: await executor(payload) };
  } catch {
    return { status: "failed" };
  }
}

function isAction(value: unknown): value is ExternalActionKind {
  return ["email_send", "message_send", "proposal_share", "platform_apply", "publish", "purchase", "project_start"].includes(String(value));
}
