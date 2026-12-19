import type { ProposalDraft } from "./proposal.js";
import type { QualifiedLead } from "./lead.js";

export type CommunicationChannel = "email" | "whatsapp" | "platform_application";

export interface CommunicationDraft {
  channel: CommunicationChannel;
  subject: string | null;
  body: string;
  status: "draft";
  recipient: null;
  sendable: false;
  warnings: string[];
}

/** Generates a short draft only. No recipient is resolved and no message is sent. */
export function createCommunicationDraft(
  lead: QualifiedLead,
  proposal: ProposalDraft,
  channel: CommunicationChannel,
): CommunicationDraft {
  if (proposal.leadId !== lead.id) throw new Error("Proposal does not belong to the supplied lead.");
  const organization = lead.organization ?? "your team";
  const service = proposal.service;
  const objective = proposal.objective;
  const body = [
    `Hello ${organization},`,
    "",
    `I came across your public request regarding ${lead.title}.`,
    `I may be able to help with ${service.toLowerCase()}.`,
    objective,
    "",
    "If this is still relevant, I would be happy to discuss the scope and confirm whether it is a good fit.",
    "",
    "Regards,",
    "DigiCoda",
  ].join("\n");
  return {
    channel,
    subject: channel === "email" ? `Regarding your ${service} request` : null,
    body,
    status: "draft",
    recipient: null,
    sendable: false,
    warnings: [
      "Draft only. Recipient and current request status have not been verified.",
      "Human must review personalization, platform rules, consent, and anti-spam requirements.",
      "Do not send without a separate exact-payload owner approval.",
    ],
  };
}
