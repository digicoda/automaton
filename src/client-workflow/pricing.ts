/**
 * Evidence-backed market benchmarks. These are comparison ranges, never a
 * proposal price. The owner must enter the final amount and delivery dates.
 * Dataset is intentionally limited to the Pakistan market until comparable,
 * current evidence is reviewed for another country/currency.
 */
export type PricingService =
  | "wordpress_business_site"
  | "woocommerce_store"
  | "custom_web_application"
  | "technical_seo_monthly"
  | "technical_seo_audit";

export interface PricingBenchmark {
  service: PricingService;
  label: string;
  market: "Pakistan";
  localities: string[];
  currency: "PKR";
  minimum: number;
  maximum: number;
  unit: "project" | "month" | "one_time";
  timeline: { minimum: number; maximum: number; unit: "weeks" | "business_days" | "months" };
  observedAt: string;
  confidence: "medium" | "low";
  evidence: Array<{ url: string; publisher: string; note: string }>;
  scopeNotes: string[];
}

export interface PricingSuggestionInput {
  service: PricingService;
  location: string;
  /** Optional scope signals narrow the comparison; they never change the market range. */
  scopeSummary?: string;
}

export interface PricingSuggestion {
  status: "suggested" | "unsupported_market" | "insufficient_evidence";
  service: PricingService;
  location: string;
  market: string | null;
  minimum: number | null;
  maximum: number | null;
  currency: string | null;
  unit: PricingBenchmark["unit"] | null;
  suggestedTimeline: PricingBenchmark["timeline"] | null;
  confidence: "medium" | "low" | null;
  evidence: PricingBenchmark["evidence"];
  scopeNotes: string[];
  ownerAction: "enter_final_price_and_timeline";
  warnings: string[];
}

const BENCHMARKS: PricingBenchmark[] = [
  {
    service: "wordpress_business_site", label: "Small business / WordPress website",
    market: "Pakistan", localities: ["Islamabad", "Rawalpindi", "Pakistan"], currency: "PKR",
    minimum: 30000, maximum: 120000, unit: "project",
    timeline: { minimum: 2, maximum: 4, unit: "weeks" }, observedAt: "2026-12-19", confidence: "medium",
    evidence: [
      { url: "https://rafenthic.com/blog/website-development-price-in-pakistan", publisher: "Rafenthic", note: "Template and semi-custom WordPress freelancer ranges; broader custom sites cost more." },
      { url: "https://coding-agency.com/web-development/", publisher: "Coding Agency", note: "Published modular Pakistan website starting prices and add-ons." },
      { url: "https://www.diginuance.com/pricing/", publisher: "Diginuance", note: "Pakistan agency WordPress project starting price and 2–4 week engagement." },
    ],
    scopeNotes: ["Use the lower half only for a tightly scoped template site with limited pages.", "Custom design, content entry, multilingual setup, integrations, migration and extensive revisions require separate scope and may exceed this band.", "Domain, hosting, premium themes/plugins and taxes are excluded unless explicitly listed."],
  },
  {
    service: "woocommerce_store", label: "WooCommerce / small-to-standard ecommerce store",
    market: "Pakistan", localities: ["Islamabad", "Rawalpindi", "Pakistan"], currency: "PKR",
    minimum: 60000, maximum: 200000, unit: "project",
    timeline: { minimum: 4, maximum: 6, unit: "weeks" }, observedAt: "2026-12-19", confidence: "medium",
    evidence: [
      { url: "https://msjdigital.agency/woocommerce-website-development-pakistan/", publisher: "MSJ Digital", note: "Basic stores PKR 60k–100k; standard custom stores PKR 100k–200k; advanced builds higher." },
      { url: "https://rafenthic.com/blog/website-development-price-in-pakistan", publisher: "Rafenthic", note: "Freelancer ecommerce range PKR 100k–300k; agency range higher." },
      { url: "https://www.diginuance.com/pricing/", publisher: "Diginuance", note: "WooCommerce storefront starting price and 4–6 week engagement." },
    ],
    scopeNotes: ["Band assumes a small or standard store; product count, payment/courier integrations and custom checkout materially affect effort.", "Multivendor, wholesale pricing, ERP/CRM integrations, complex inventory and custom plugins are outside this baseline.", "Payment gateway, courier, hosting, paid extensions and product photography/content costs are separate."],
  },
  {
    service: "custom_web_application", label: "Custom web application / portal",
    market: "Pakistan", localities: ["Islamabad", "Rawalpindi", "Pakistan"], currency: "PKR",
    minimum: 200000, maximum: 600000, unit: "project",
    timeline: { minimum: 8, maximum: 12, unit: "weeks" }, observedAt: "2026-12-19", confidence: "low",
    evidence: [
      { url: "https://rafenthic.com/blog/website-development-price-in-pakistan", publisher: "Rafenthic", note: "Freelancer web app / portal band PKR 200k–600k." },
      { url: "https://www.diginuance.com/pricing/", publisher: "Diginuance", note: "Custom web application MVP starts at PKR 600k; 8–12 week typical engagement." },
    ],
    scopeNotes: ["Use only for a clearly bounded MVP; authentication, roles, dashboards, APIs and deployment must be enumerated.", "Security-sensitive, regulated, high-availability, multi-tenant or large integrations require a separate discovery estimate.", "Third-party infrastructure, hosting, licenses and ongoing support are excluded."],
  },
  {
    service: "technical_seo_monthly", label: "Technical / ongoing SEO retainer",
    market: "Pakistan", localities: ["Islamabad", "Rawalpindi", "Pakistan"], currency: "PKR",
    minimum: 25000, maximum: 90000, unit: "month",
    timeline: { minimum: 3, maximum: 6, unit: "months" }, observedAt: "2026-12-19", confidence: "medium",
    evidence: [
      { url: "https://hetcodigital.com/services/seo-services/", publisher: "Hetco Digital", note: "Pakistan SEO range PKR 25k–200k+ monthly; Islamabad service page." },
      { url: "https://khalidmarjan.com/pricing-plan/", publisher: "Khalid Marjan", note: "Published local SEO packages PKR 25k, 60k and 100k per month." },
      { url: "https://devsteem.com/services/seo-services-pakistan/", publisher: "DevSteem", note: "Published monthly SEO packages PKR 25k, 45k and 75k." },
    ],
    scopeNotes: ["Lower band fits limited local SEO / a small site; upper band assumes broader technical work and ongoing deliverables.", "Confirm page count, keyword set, content production, link acquisition, reporting and implementation responsibility.", "Do not promise rankings or guaranteed leads; third-party content and link placement costs must be disclosed."],
  },
  {
    service: "technical_seo_audit", label: "One-time technical SEO audit",
    market: "Pakistan", localities: ["Islamabad", "Rawalpindi", "Pakistan"], currency: "PKR",
    minimum: 15000, maximum: 50000, unit: "one_time",
    timeline: { minimum: 3, maximum: 10, unit: "business_days" }, observedAt: "2026-12-19", confidence: "low",
    evidence: [
      { url: "https://visiventro.com/seo/packages/", publisher: "Visiventro", note: "Published one-time SEO audit starting at PKR 15k." },
      { url: "https://hetcodigital.com/services/seo-services/", publisher: "Hetco Digital", note: "Published ongoing SEO packages and technical audit/fix scope; upper audit band is a cautious planning allowance, not a quoted market average." },
    ],
    scopeNotes: ["Audit-only deliverable: findings, evidence, severity and prioritized recommendations; implementation is separate.", "Large ecommerce sites, international SEO, migrations and log-file analysis need a custom quote."],
  },
];

export function suggestMarketPricing(input: PricingSuggestionInput): PricingSuggestion {
  if (typeof input.location !== "string" || !input.location.trim() || input.location.trim().length > 160) {
    throw new Error("A valid market location is required.");
  }
  const location = input.location.trim();
  const normalized = location.toLowerCase();
  const isPakistan = /\b(pakistan|islamabad|rawalpindi|lahore|karachi|peshawar|quetta|faisalabad)\b/.test(normalized);
  if (!isPakistan) {
    return {
      status: "unsupported_market", service: input.service, location, market: null,
      minimum: null, maximum: null, currency: null, unit: null, suggestedTimeline: null,
      confidence: null, evidence: [], scopeNotes: [],
      ownerAction: "enter_final_price_and_timeline",
      warnings: ["No verified benchmark is currently configured for this country/city. Do not reuse Pakistan PKR rates or silently convert currency; collect local evidence first."],
    };
  }
  const benchmark = BENCHMARKS.find((item) => item.service === input.service);
  if (!benchmark) {
    return {
      status: "insufficient_evidence", service: input.service, location, market: "Pakistan",
      minimum: null, maximum: null, currency: null, unit: null, suggestedTimeline: null,
      confidence: null, evidence: [], scopeNotes: [],
      ownerAction: "enter_final_price_and_timeline",
      warnings: ["There is not enough comparable published evidence for this service. Prepare a scope-first custom estimate; no price is invented."],
    };
  }
  return {
    status: "suggested", service: input.service, location, market: benchmark.market,
    minimum: benchmark.minimum, maximum: benchmark.maximum, currency: benchmark.currency,
    unit: benchmark.unit, suggestedTimeline: { ...benchmark.timeline },
    confidence: benchmark.confidence, evidence: benchmark.evidence.map((item) => ({ ...item })),
    scopeNotes: [...benchmark.scopeNotes],
    ownerAction: "enter_final_price_and_timeline",
    warnings: [
      "Indicative public-market benchmark only, not a guaranteed rate, salary, or client budget.",
      "Sources are published provider prices and may be promotional, incomplete or not directly comparable.",
      "Final amount and delivery timeline must be manually entered by the owner after reviewing requirements, effort, risk, taxes and payment terms.",
      ...(input.scopeSummary ? ["The supplied scope summary is context only; it does not automatically change this benchmark."] : []),
    ],
  };
}

export function listPricingBenchmarks(): PricingBenchmark[] {
  return BENCHMARKS.map((item) => ({
    ...item, localities: [...item.localities], timeline: { ...item.timeline },
    evidence: item.evidence.map((source) => ({ ...source })), scopeNotes: [...item.scopeNotes],
  }));
}
