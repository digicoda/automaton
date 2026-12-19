import { describe, expect, it } from "vitest";
import { consumeApproval, createApprovalRequest, decideApproval, executeApprovedAction, getApprovalRequest } from "./approval.js";

class MemoryStore {
  private values = new Map<string, string>();
  getKV(key: string) { return this.values.get(key); }
  setKV(key: string, value: string) { this.values.set(key, value); }
  deleteKV(key: string) { this.values.delete(key); }
}

describe("external action approval ledger", () => {
  it("requires approval bound to the exact payload and consumes once", () => {
    const db = new MemoryStore();
    const now = new Date("2026-12-01T00:00:00.000Z");
    const payload = { to: "client@example.com", body: "Approved draft" };
    const request = createApprovalRequest(db, "email_send", "Send approved proposal email", payload, now);
    expect(decideApproval(db, request.id, "approve", { ...payload, body: "changed" }, now)).toBeNull();
    expect(decideApproval(db, request.id, "approve", payload, now)?.status).toBe("approved");
    expect(consumeApproval(db, request.id, payload, now)?.status).toBe("consumed");
    expect(consumeApproval(db, request.id, payload, now)).toBeNull();
    expect(getApprovalRequest(db, request.id)?.status).toBe("consumed");
  });

  it("expires pending approvals and rejects altered payloads", () => {
    const db = new MemoryStore();
    const now = new Date("2026-12-01T00:00:00.000Z");
    const request = createApprovalRequest(db, "proposal_share", "Share proposal with owner-approved recipient", { id: 1 }, now);
    expect(decideApproval(db, request.id, "approve", { id: 1 }, new Date(now.getTime() + 16 * 60_000))?.status).toBe("expired");
    expect(consumeApproval(db, request.id, { id: 1 })).toBeNull();
  });

  it("rejects non-JSON and circular payloads", () => {
    const db = new MemoryStore();
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => createApprovalRequest(db, "publish", "Publish owner-approved content draft", circular)).toThrow();
    expect(() => createApprovalRequest(db, "publish", "Publish owner-approved content draft", { value: undefined })).toThrow();
  });

  it("executes only after exact approval is consumed and never replays", async () => {
    const db = new MemoryStore();
    const payload = { content: "Owner-approved message" };
    const request = createApprovalRequest(db, "message_send", "Send owner-approved message", payload);
    let calls = 0;
    expect(await executeApprovedAction(db, request.id, "message_send", payload, () => { calls++; return "sent"; }))
      .toEqual({ status: "not_approved" });
    expect(calls).toBe(0);
    expect(await executeApprovedAction(db, request.id, "email_send", payload, () => { calls++; return "sent"; }))
      .toEqual({ status: "not_approved" });
    expect(calls).toBe(0);
    decideApproval(db, request.id, "approve", payload);
    const result = await executeApprovedAction(db, request.id, "message_send", payload, () => { calls++; return "sent"; });
    expect(result).toEqual({ status: "executed", result: "sent" });
    expect(calls).toBe(1);
    expect(getApprovalRequest(db, request.id)?.status).toBe("consumed");
    expect(await executeApprovedAction(db, request.id, "message_send", payload, () => { calls++; return "sent"; }))
      .toEqual({ status: "not_approved" });
    expect(calls).toBe(1);
  });

  it("consumes approval before execution and requires a new approval after failure", async () => {
    const db = new MemoryStore();
    const payload = { recipient: "owner-approved-recipient" };
    const request = createApprovalRequest(db, "email_send", "Send owner-approved email", payload);
    decideApproval(db, request.id, "approve", payload);
    expect(await executeApprovedAction(db, request.id, "email_send", payload, () => { throw new Error("provider failed"); }))
      .toEqual({ status: "failed" });
    expect(getApprovalRequest(db, request.id)?.status).toBe("consumed");
  });

  it("does not execute an external action itself", () => {
    const db = new MemoryStore();
    const request = createApprovalRequest(db, "publish", "Publish owner-approved content draft", { content: "x" });
    expect(request.status).toBe("pending");
    expect(request.payloadDigest).toMatch(/^[a-f0-9]{64}$/);
  });
});
