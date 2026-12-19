import { describe, expect, it } from "vitest";
import { appendWorkflowAuditEvent, listWorkflowAuditEvents, saveQualifiedLead, getQualifiedLead, deleteQualifiedLead } from "./repository.js";
import type { QualifiedLead } from "./lead.js";

class MemoryStore {
  private values = new Map<string, string>();
  getKV(key: string) { return this.values.get(key); }
  setKV(key: string, value: string) { this.values.set(key, value); }
  deleteKV(key: string) { this.values.delete(key); }
}
const lead = { id: "lead-1", title: "WordPress repair", evidence: [] } as unknown as QualifiedLead;

describe("client workflow repository", () => {
  it("stores, reads and deletes a bounded lead", () => {
    const db = new MemoryStore();
    saveQualifiedLead(db, lead);
    expect(getQualifiedLead(db, "lead-1")?.title).toBe("WordPress repair");
    expect(deleteQualifiedLead(db, "lead-1")).toBe(true);
    expect(getQualifiedLead(db, "lead-1")).toBeNull();
  });

  it("records bounded audit events newest first", () => {
    const db = new MemoryStore();
    appendWorkflowAuditEvent(db, { entityType: "lead", entityId: "lead-1", event: "qualified", details: { score: 60 } });
    appendWorkflowAuditEvent(db, { entityType: "proposal", entityId: "proposal-1", event: "drafted", details: { sent: false } });
    expect(listWorkflowAuditEvents(db).map((event) => event.event)).toEqual(["drafted", "qualified"]);
    expect(() => appendWorkflowAuditEvent(db, {
      entityType: "lead", entityId: "lead-1", event: "bad", details: { huge: "x".repeat(501) },
    })).toThrow();
  });
});
