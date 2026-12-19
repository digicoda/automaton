import type { QualifiedLead } from "./lead.js";

export interface ProposalDraftInput {
  lead: QualifiedLead;
  service: string;
  objective: string;
  scope: string[];
  deliverables: string[];
  milestones: Array<{ name: string; acceptanceCriteria: string[] }>;
  exclusions: string[];
  assumptions: string[];
  /** Optional owner-entered amount; never generated or estimated by Automaton. */
  price?: { amount: number; currency: string; paymentTerms: string };
  validUntil?: string;
}

export interface ProposalDraft {
  id: string;
  status: "draft";
  createdAt: string;
  leadId: string;
  clientOrganization: string | null;
  sourceUrl: string;
  service: string;
  objective: string;
  scope: string[];
  deliverables: string[];
  milestones: Array<{ name: string; acceptanceCriteria: string[] }>;
  exclusions: string[];
  assumptions: string[];
  price: ProposalDraftInput["price"] | null;
  validUntil: string | null;
  ownerReviewRequired: true;
  limitations: string[];
}

export function createProposalDraft(input: ProposalDraftInput, now = new Date()): ProposalDraft {
  const service = requiredText(input.service, "service", 100);
  const objective = requiredText(input.objective, "objective", 1_000);
  const scope = boundedList(input.scope, "scope", 20, 500);
  const deliverables = boundedList(input.deliverables, "deliverables", 20, 500);
  if (scope.length === 0 || deliverables.length === 0) {
    throw new Error("Proposal must include at least one scope item and one deliverable.");
  }
  const exclusions = boundedList(input.exclusions, "exclusions", 30, 500);
  const assumptions = boundedList(input.assumptions, "assumptions", 30, 500);
  if (!Array.isArray(input.milestones) || input.milestones.length < 1 || input.milestones.length > 20) {
    throw new Error("milestones must contain between 1 and 20 items.");
  }
  const milestones = input.milestones.map((milestone) => {
    if (!milestone || typeof milestone !== "object") throw new Error("Each milestone must be an object.");
    return {
      name: requiredText(milestone.name, "milestone name", 120),
      acceptanceCriteria: boundedList(milestone.acceptanceCriteria, "acceptance criteria", 20, 500),
    };
  });
  if (milestones.some((item) => item.acceptanceCriteria.length === 0)) {
    throw new Error("Every milestone must have at least one acceptance criterion.");
  }
  if (input.price && (!Number.isFinite(input.price.amount) || input.price.amount < 0 ||
      typeof input.price.currency !== "string" || !/^[A-Z]{3}$/.test(input.price.currency) ||
      typeof input.price.paymentTerms !== "string" || !input.price.paymentTerms.trim() || input.price.paymentTerms.length > 500)) {
    throw new Error("Owner-entered price must have a non-negative amount, ISO currency code, and payment terms.");
  }
  const validUntil = input.validUntil ? new Date(input.validUntil) : null;
  if (validUntil && (!Number.isFinite(validUntil.getTime()) || validUntil.getTime() <= now.getTime())) {
    throw new Error("validUntil must be a future date.");
  }
  return {
    id: `proposal-${input.lead.id}`,
    status: "draft",
    createdAt: now.toISOString(),
    leadId: input.lead.id,
    clientOrganization: input.lead.organization,
    sourceUrl: input.lead.sourceUrl,
    service,
    objective,
    scope,
    deliverables,
    milestones,
    exclusions,
    assumptions,
    price: input.price ? { ...input.price } : null,
    validUntil: validUntil?.toISOString() ?? null,
    ownerReviewRequired: true,
    limitations: [
      "Draft only: no proposal has been sent or shared.",
      "Price is omitted unless explicitly entered by the owner; no market price or budget is inferred.",
      "Owner must verify scope, legal terms, intellectual property, taxes, payment milestones, and client identity.",
      "Acceptance criteria are proposed project criteria, not a guarantee of outcome.",
    ],
  };
}

export interface ProjectTask {
  id: string;
  title: string;
  description: string;
  dependsOn: string[];
  acceptanceCriteria: string[];
  status: "planned";
}

export function planProjectTasks(proposal: ProposalDraft): ProjectTask[] {
  const tasks: ProjectTask[] = [];
  let previous: string[] = [];
  for (const [index, milestone] of proposal.milestones.entries()) {
    const id = `task-${index + 1}`;
    tasks.push({
      id,
      title: milestone.name,
      description: `Deliver milestone for proposal ${proposal.id}. Confirm scope and assumptions before work.`,
      dependsOn: [...previous],
      acceptanceCriteria: [...milestone.acceptanceCriteria],
      status: "planned",
    });
    previous = [id];
  }
  tasks.push({
    id: "task-final-qa",
    title: "Final QA and owner acceptance",
    description: "Run the agreed checks, record defects and obtain owner/client acceptance before delivery.",
    dependsOn: previous,
    acceptanceCriteria: ["Agreed QA checklist is completed", "Known limitations and defects are documented", "Owner acceptance is recorded"],
    status: "planned",
  });
  return tasks;
}

function requiredText(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new Error(`${field} must contain 1–${max} characters.`);
  }
  return value.trim();
}

function boundedList(value: unknown, field: string, maxItems: number, maxLength: number): string[] {
  if (!Array.isArray(value) || value.length > maxItems) throw new Error(`${field} must contain at most ${maxItems} items.`);
  return value.map((item) => requiredText(item, field, maxLength));
}
