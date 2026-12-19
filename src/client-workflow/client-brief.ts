import type { QualifiedLead } from "./lead.js";

export interface ClientResearchBrief {
  leadId: string;
  organization: string | null;
  title: string;
  source: { id: string; name: string; url: string; retrievedAt: string };
  evidenceFacts: Array<{ field: string; value: string; sourceUrl: string; observedAt: string }>;
  unknowns: string[];
  reviewWarnings: string[];
}

/** Builds a fact-only brief from explicitly retained evidence; never fetches or invents facts. */
export function buildClientResearchBrief(lead: QualifiedLead): ClientResearchBrief {
  if (!isHttpsUrl(lead.sourceUrl) || !Number.isFinite(Date.parse(lead.retrievedAt))) {
    throw new Error("Client brief requires an HTTPS source URL and valid retrieval timestamp.");
  }
  const evidenceFacts = lead.evidence
    .filter((item) => item.field.trim() && item.excerpt.trim() && isHttpsUrl(item.sourceUrl) &&
      Number.isFinite(Date.parse(item.observedAt)))
    .map((item) => ({
      field: item.field.slice(0, 80),
      value: item.excerpt.slice(0, 500),
      sourceUrl: item.sourceUrl,
      observedAt: new Date(item.observedAt).toISOString(),
    }));
  const known = new Set(evidenceFacts.map((item) => item.field.toLowerCase()));
  const unknowns = ["website", "country eligibility", "decision maker", "budget", "buying intent"]
    .filter((field) => !known.has(field));
  return {
    leadId: lead.id,
    organization: lead.organization,
    title: lead.title,
    source: { id: lead.sourceId, name: lead.sourceName, url: lead.sourceUrl, retrievedAt: lead.retrievedAt },
    evidenceFacts,
    unknowns,
    reviewWarnings: [
      "Facts are copied from retained source evidence; verify the source and date before relying on them.",
      "Unknown fields are intentionally not inferred.",
      "Do not add personal contact data or treat this brief as consent to contact the organization.",
      ...lead.limitations,
    ],
  };
}

function isHttpsUrl(value: string): boolean {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}
