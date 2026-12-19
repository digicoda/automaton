import type { DigiCodaServiceCategory } from "./lead.js";
import type { ProposalDraft } from "./proposal.js";

export interface QaCheck {
  id: string;
  category: "functional" | "security" | "accessibility" | "performance" | "seo" | "commerce" | "delivery";
  description: string;
  required: boolean;
  status: "not_run";
  evidenceRequired: string;
}

const COMMON: QaCheck[] = [
  { id: "scope-match", category: "delivery", description: "Verify every agreed deliverable and exclusion against the approved scope.", required: true, status: "not_run", evidenceRequired: "Owner-reviewed scope checklist" },
  { id: "backup-rollback", category: "security", description: "Confirm an authorized backup and rollback path exists before production changes.", required: true, status: "not_run", evidenceRequired: "Backup reference and rollback notes; do not store secrets" },
  { id: "secrets-scan", category: "security", description: "Check that credentials, tokens, private keys and customer data are not exposed in source or logs.", required: true, status: "not_run", evidenceRequired: "Secret-scan report with secret values redacted" },
  { id: "responsive", category: "accessibility", description: "Review agreed key pages at mobile, tablet and desktop viewport sizes.", required: true, status: "not_run", evidenceRequired: "Viewport screenshots or test report" },
  { id: "keyboard", category: "accessibility", description: "Check keyboard navigation, visible focus and meaningful form labels.", required: true, status: "not_run", evidenceRequired: "Accessibility checklist or automated report" },
  { id: "errors", category: "functional", description: "Check browser/server errors and verify critical user journeys.", required: true, status: "not_run", evidenceRequired: "Redacted console/log and journey test results" },
  { id: "owner-acceptance", category: "delivery", description: "Record owner acceptance and unresolved limitations before release.", required: true, status: "not_run", evidenceRequired: "Dated owner acceptance record" },
];

const SERVICE_CHECKS: Partial<Record<DigiCodaServiceCategory, QaCheck[]>> = {
  wordpress: [
    { id: "wp-core", category: "security", description: "Verify WordPress core, theme and plugin versions and remove unused components where authorized.", required: true, status: "not_run", evidenceRequired: "Version inventory and approved change list" },
    { id: "wp-admin", category: "security", description: "Review admin roles, least privilege and exposed debug settings.", required: true, status: "not_run", evidenceRequired: "Redacted configuration checklist" },
  ],
  woocommerce: [
    { id: "woo-checkout", category: "commerce", description: "Test cart, checkout, order confirmation and failure paths using a sandbox/test gateway.", required: true, status: "not_run", evidenceRequired: "Test order IDs with personal/payment data removed" },
    { id: "woo-tax-shipping", category: "commerce", description: "Verify owner-provided tax, currency and shipping rules without changing live financial settings.", required: true, status: "not_run", evidenceRequired: "Approved expected-results matrix" },
  ],
  prestashop: [
    { id: "ps-order", category: "commerce", description: "Test product, cart, checkout and order lifecycle in a non-production/test flow.", required: true, status: "not_run", evidenceRequired: "Redacted test-order report" },
  ],
  magento: [
    { id: "magento-index", category: "functional", description: "Check cache/indexer health and critical storefront flows in the agreed environment.", required: true, status: "not_run", evidenceRequired: "Redacted health and storefront test report" },
  ],
  technical_seo: [
    { id: "seo-indexability", category: "seo", description: "Review robots directives, canonical URLs, sitemap and indexability for agreed pages.", required: true, status: "not_run", evidenceRequired: "Crawl/indexability report" },
    { id: "seo-metadata", category: "seo", description: "Check title, meta description, headings, structured data and broken links.", required: true, status: "not_run", evidenceRequired: "Page-level SEO checklist" },
    { id: "seo-vitals", category: "performance", description: "Record Core Web Vitals or agreed performance measurements before and after changes.", required: true, status: "not_run", evidenceRequired: "Dated performance report" },
  ],
};

export function buildDeliveryQaChecklist(
  proposal: ProposalDraft,
  services: readonly DigiCodaServiceCategory[],
): QaCheck[] {
  const checks = [...COMMON, ...services.flatMap((service) => SERVICE_CHECKS[service] ?? [])];
  const unique = new Map(checks.map((check) => [check.id, check]));
  if (proposal.deliverables.length === 0) throw new Error("Proposal must contain deliverables before QA planning.");
  return [...unique.values()].map((check) => ({ ...check }));
}
