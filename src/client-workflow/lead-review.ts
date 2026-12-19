import type { QualifiedLead } from "./lead.js";
export type LeadReviewStatus = "research_required" | "owner_review" | "qualified_for_proposal_draft";
export interface LeadReview {
  leadId: string; status: LeadReviewStatus; priorityScore: number; priorityBand: string;
  verification: QualifiedLead["verification"]; matchedServices: QualifiedLead["matchedServices"];
  evidenceCoverage: { total: number; datedHttps: number; fields: string[] };
  blockers: string[]; nextActions: string[];
  contactPermission: "not_established"; limitations: string[];
}
/** Deterministic review queue; score is not intent, conversion probability, or consent. */
export function buildLeadReview(lead: QualifiedLead): LeadReview {
  const datedHttps = lead.evidence.filter((item) => {
    try { return new URL(item.sourceUrl).protocol === "https:" && Number.isFinite(Date.parse(item.observedAt)); }
    catch { return false; }
  });
  const fields = [...new Set(datedHttps.map((item) => item.field.trim()).filter(Boolean))].sort();
  const blockers: string[] = [], nextActions: string[] = [];
  if (lead.verification === "unverified") blockers.push("No retained evidence is available to verify this lead.");
  if (lead.verification !== "verified") nextActions.push("Verify the organization using an authoritative public source and retain the evidence.");
  if (datedHttps.length === 0) blockers.push("No dated HTTPS evidence is available for a defensible research brief.");
  if (lead.matchedServices.length === 0) {
    blockers.push("No configured DigiCoda service has a clear match in the available record.");
    nextActions.push("Review the original source manually and map it to an owner-configured service, if appropriate.");
  }
  if (lead.assessment.score < 30) nextActions.push("Collect more relevant public evidence before spending time on a proposal.");
  else if (lead.assessment.score < 60) nextActions.push("Review evidence quality and confirm service fit before drafting.");
  if (lead.assessment.score >= 60 && lead.matchedServices.length > 0 && lead.verification === "verified") {
    nextActions.push("Prepare a scoped proposal draft and confirm deliverables, exclusions, acceptance criteria, price and timeline.");
  }
  if (!fields.includes("website")) nextActions.push("Find and verify the official website, if one exists.");
  if (!fields.includes("organization")) nextActions.push("Confirm the organization name from a public source.");
  nextActions.push("Recheck that the source is current and relevant before any outreach.");
  nextActions.push("Do not contact anyone until the owner confirms an appropriate contact route and approves the exact message.");
  const status: LeadReviewStatus = lead.verification === "unverified" || datedHttps.length === 0
    ? "research_required"
    : lead.assessment.score >= 60 && lead.matchedServices.length > 0 && lead.verification === "verified"
      ? "qualified_for_proposal_draft" : "owner_review";
  return {
    leadId: lead.id, status, priorityScore: lead.assessment.score, priorityBand: lead.assessment.band,
    verification: lead.verification, matchedServices: [...lead.matchedServices],
    evidenceCoverage: { total: lead.evidence.length, datedHttps: datedHttps.length, fields },
    blockers, nextActions: [...new Set(nextActions)], contactPermission: "not_established",
    limitations: [
      "Qualification status only determines the next internal workflow step; it is not a conversion prediction or proof of buying intent.",
      "Proposal-draft readiness is not contact approval or permission to send a message.",
      "Only retained dated HTTPS evidence is counted; source freshness still requires owner review.",
      ...lead.limitations,
    ],
  };
}
