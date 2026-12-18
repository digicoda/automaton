export interface OpportunitySignals {
  /** A public source explicitly asks for the relevant service. */
  explicitServiceRequest?: boolean;
  /** A public, dated signal is recent enough for the configured research window. */
  recentPublicActivity?: boolean;
  /** Organization identity is supported by a first-party or authoritative source. */
  verifiedOrganization?: boolean;
  /** The organization's official website URL has been verified. */
  verifiedWebsite?: boolean;
  /** A specific website/SEO/commerce issue was observed and recorded as evidence. */
  observedTechnicalIssue?: boolean;
  /** The observed need matches a service the owner has explicitly configured. */
  configuredServiceFit?: boolean;
  /** A relevant public hiring post, RFP, or procurement notice exists. */
  relevantHiringOrRfp?: boolean;
}

export type OpportunityBand = "high" | "medium" | "low";

export interface OpportunityAssessment {
  score: number;
  band: OpportunityBand;
  reasons: string[];
  limitations: string[];
}

/**
 * Transparent evidence-weighted triage. This ranks research for human review;
 * it does not estimate budget, buying intent, revenue, or likelihood of conversion.
 */
export function assessOpportunity(signals: OpportunitySignals): OpportunityAssessment {
  const weights: Array<[keyof OpportunitySignals, number, string]> = [
    ["explicitServiceRequest", 30, "A public source explicitly requests a relevant service."],
    ["observedTechnicalIssue", 20, "A specific technical or website issue is supported by evidence."],
    ["configuredServiceFit", 20, "The observed need matches an owner-configured DigiCoda service."],
    ["verifiedOrganization", 10, "The organization identity is verified by a reliable public source."],
    ["recentPublicActivity", 10, "A recent public activity signal is available."],
    ["verifiedWebsite", 5, "An official website URL has been verified."],
    ["relevantHiringOrRfp", 5, "A relevant public hiring notice or RFP is available."],
  ];

  let score = 0;
  const reasons: string[] = [];
  for (const [key, weight, reason] of weights) {
    if (signals[key] === true) {
      score += weight;
      reasons.push(reason);
    }
  }

  const band: OpportunityBand = score >= 70 ? "high" : score >= 40 ? "medium" : "low";
  const limitations = [
    "Score is a research-priority indicator, not a prediction of conversion or willingness to pay.",
    "No budget, revenue, decision-maker identity, or purchasing intent is inferred.",
    "A human must review the source evidence before any outreach.",
  ];

  if (reasons.length === 0) reasons.push("No positive evidence signals were supplied; retain as an unqualified research lead.");
  return { score, band, reasons, limitations };
}
