import type { ResearchRecord } from "../research/types.js";
import { assessOpportunity, type OpportunityAssessment } from "../research/opportunity.js";

export const DIGICODA_SERVICE_CATEGORIES = [
  "wordpress",
  "woocommerce",
  "prestashop",
  "magento",
  "web_development",
  "technical_seo",
  "automation",
  "ai_integration",
] as const;

export type DigiCodaServiceCategory = typeof DIGICODA_SERVICE_CATEGORIES[number];
export type LeadVerification = "verified" | "partially_verified" | "unverified";

export interface LeadQualificationInput {
  record: ResearchRecord;
  /** Service categories explicitly configured by the owner. */
  configuredServices: readonly DigiCodaServiceCategory[];
  /** Evidence-backed signals only; never infer these from company size or tone. */
  explicitServiceRequest?: boolean;
  observedTechnicalIssue?: boolean;
  verifiedOrganization?: boolean;
  verifiedWebsite?: boolean;
  recentPublicActivity?: boolean;
  relevantHiringOrRfp?: boolean;
  evidenceReviewedAt?: string;
  /** Exact ResearchEvidence.field values supporting each optional signal. */
  signalEvidenceFields?: Partial<Record<
    "explicitServiceRequest" | "observedTechnicalIssue" | "recentPublicActivity" | "relevantHiringOrRfp",
    readonly string[]
  >>;
}

export interface QualifiedLead {
  id: string;
  sourceRecordId: string;
  organization: string | null;
  title: string;
  sourceUrl: string;
  sourceId: string;
  sourceName: string;
  retrievedAt: string;
  matchedServices: DigiCodaServiceCategory[];
  verification: LeadVerification;
  assessment: OpportunityAssessment;
  evidence: ResearchRecord["evidence"];
  limitations: string[];
}

/**
 * Deterministic lead triage. Missing facts remain unknown; no budget, intent,
 * revenue, contact identity, or conversion likelihood is fabricated.
 */
export function qualifyLead(input: LeadQualificationInput): QualifiedLead {
  const { record } = input;
  const configured = new Set(input.configuredServices);
  const text = [record.title, record.summary ?? "", record.roleOrCategory ?? "", record.industry ?? ""]
    .join(" ").toLowerCase();
  const matchedServices = DIGICODA_SERVICE_CATEGORIES.filter((service) =>
    configured.has(service) && serviceKeywords[service].some((keyword) => text.includes(keyword)),
  );

  const evidenceReviewed = typeof input.evidenceReviewedAt === "string" &&
    Number.isFinite(Date.parse(input.evidenceReviewedAt)) && Date.parse(input.evidenceReviewedAt) <= Date.now();
  const verifiedOrganization = input.verifiedOrganization === true &&
    record.recordType === "company" && record.evidence.some((item) => item.field === "organization");
  const verifiedWebsite = input.verifiedWebsite === true &&
    record.evidence.some((item) => item.field === "website" || item.field === "sourceUrl");
  const hasSignalEvidence = (signal: "explicitServiceRequest" | "observedTechnicalIssue" | "recentPublicActivity" | "relevantHiringOrRfp") =>
    (input.signalEvidenceFields?.[signal] ?? []).some((field) =>
      record.evidence.some((item) => item.field === field),
    );
  const assessment = assessOpportunity({
    explicitServiceRequest: input.explicitServiceRequest === true && hasSignalEvidence("explicitServiceRequest"),
    observedTechnicalIssue: input.observedTechnicalIssue === true && hasSignalEvidence("observedTechnicalIssue"),
    configuredServiceFit: matchedServices.length > 0,
    verifiedOrganization,
    verifiedWebsite,
    recentPublicActivity: input.recentPublicActivity === true && hasSignalEvidence("recentPublicActivity"),
    relevantHiringOrRfp: input.relevantHiringOrRfp === true && hasSignalEvidence("relevantHiringOrRfp"),
  });

  const evidenceCount = record.evidence.length;
  const verification: LeadVerification = verifiedOrganization && evidenceCount > 0 && evidenceReviewed
    ? "verified"
    : evidenceCount > 0 ? "partially_verified" : "unverified";
  const limitations = [
    ...record.limitations,
    "A high score means review priority only; it is not proof of budget, buying intent, or willingness to pay.",
    "Service matching is keyword-based triage and requires human review.",
    "No personal contact details are collected or inferred.",
  ];
  if (!evidenceReviewed) limitations.push("Evidence has not been marked as reviewed by an owner.");
  if (!record.country) limitations.push("Country eligibility or service location is unknown.");
  return {
    id: record.recordId,
    sourceRecordId: record.recordId,
    organization: record.organization,
    title: record.title,
    sourceUrl: record.sourceUrl,
    sourceId: record.sourceId,
    sourceName: record.sourceName,
    retrievedAt: record.retrievedAt,
    matchedServices,
    verification,
    assessment,
    evidence: record.evidence.map((item) => ({ ...item })),
    limitations: [...new Set(limitations)],
  };
}

const serviceKeywords: Record<DigiCodaServiceCategory, readonly string[]> = {
  wordpress: ["wordpress", "wp site", "wordpress website"],
  woocommerce: ["woocommerce", "woo commerce", "online store", "checkout"],
  prestashop: ["prestashop"],
  magento: ["magento", "adobe commerce"],
  web_development: ["web development", "website", "web app", "frontend", "backend"],
  technical_seo: ["technical seo", "seo audit", "core web vitals", "indexing", "search engine optimization"],
  automation: ["automation", "workflow", "api integration", "n8n", "zapier"],
  ai_integration: ["ai agent", "llm", "chatbot", "artificial intelligence", "ai integration"],
};
