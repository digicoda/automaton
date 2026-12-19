import { describe, expect, it } from "vitest";
import { createCommunicationDraft } from "./communication.js";
import type { QualifiedLead } from "./lead.js";
import type { ProposalDraft } from "./proposal.js";

const lead = { id: "lead-1", organization: "Example", title: "Website repair request" } as QualifiedLead;
const proposal = { leadId: "lead-1", service: "WordPress repair", objective: "Fix agreed defects." } as ProposalDraft;

describe("communication drafts", () => {
  it("creates an unsent email with no resolved recipient", () => {
    const draft = createCommunicationDraft(lead, proposal, "email");
    expect(draft.status).toBe("draft");
    expect(draft.recipient).toBeNull();
    expect(draft.sendable).toBe(false);
    expect(draft.subject).toContain("WordPress");
  });

  it("rejects a proposal attached to a different lead", () => {
    expect(() => createCommunicationDraft(lead, { ...proposal, leadId: "lead-2" }, "whatsapp")).toThrow();
  });
});
