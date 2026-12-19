/**
 * Evidence-led pricing guidance. Benchmarks are reference points, not quotes.
 * The client market anchors competitiveness; the owner-entered delivery cost
 * and target margin protect the supplier's economics. No FX is inferred.
 */
export type PricingService =
  | "wordpress_business_site"
  | "woocommerce_store"
  | "custom_web_application"
  | "technical_seo_monthly"
  | "technical_seo_audit";

export type PricingMarket = "Pakistan" | "United States" | "United Kingdom";
export type PricingCurrency = "PKR" | "USD" | "GBP";
export type PricingUnit = "project" | "month" | "one_time" | "hour";

export interface PricingBenchmark {
  service: PricingService; label: string; market: "Pakistan";
  localities: string[]; currency: "PKR"; minimum: number; maximum: number;
  unit: Exclude<PricingUnit, "hour">;
  timeline: { minimum: number; maximum: number; unit: "weeks" | "business_days" | "months" };
  observedAt: string; confidence: "medium" | "low";
  evidence: Array<{ url: string; publisher: string; note: string }>;
  scopeNotes: string[];
}
export interface MarketHourlyBenchmark {
  service: PricingService; market: Exclude<PricingMarket, "Pakistan">;
  currency: Exclude<PricingCurrency, "PKR">; minimum: number; maximum: number;
  segment: "freelancer" | "specialist_freelancer" | "mixed_freelancer";
  confidence: "medium" | "low"; observedAt: string;
  evidence: Array<{ url: string; publisher: string; note: string }>;
}
export interface PricingSuggestionInput {
  service: PricingService;
  /** Client's location, e.g. "Austin, United States" or "London, UK". */
  location: string;
  /** Optional explicit market override; location is still retained for audit. */
  clientMarket?: PricingMarket;
  /** Where DigiCoda performs delivery. Defaults to Pakistan; never changes client market. */
  deliveryMarket?: "Pakistan";
  /** Competitive offshore position as a share of the client's local benchmark. Defaults 0.50–0.75. */
  competitivePosition?: { minimumShare: number; maximumShare: number };
  /** Owner-entered cost per delivery hour, already expressed in the client's quote currency. */
  deliveryCostPerHourInClientCurrency?: number;
  /** Owner-entered overhead per delivery hour, same currency as client quote. */
  overheadPerHourInClientCurrency?: number;
  /** Required if delivery cost is supplied; gross margin percent, e.g. 35 means 35%. */
  targetGrossMarginPercent?: number;
  /** Optional scoped estimate; enables indicative project total, not an automatic quote. */
  estimatedHours?: number;
  scopeSummary?: string;
}
export interface PricingSuggestion {
  status: "suggested" | "unsupported_market" | "insufficient_evidence" | "margin_floor_exceeds_market_ceiling";
  service: PricingService; location: string; market: string | null;
  minimum: number | null; maximum: number | null; currency: string | null;
  unit: PricingUnit | null;
  suggestedTimeline: PricingBenchmark["timeline"] | null;
  confidence: "medium" | "low" | null;
  evidence: Array<{ url: string; publisher: string; note: string }>;
  scopeNotes: string[];
  ownerAction: "enter_final_price_and_timeline";
  warnings: string[];
  deliveryMarket: "Pakistan";
  pricingBasis: "client_market_anchor" | "pakistan_local_benchmark" | "none";
  localMarketHourlyBenchmark: { minimum: number; maximum: number; currency: string; segment: string } | null;
  competitiveHourlyRange: { minimum: number; maximum: number; currency: string } | null;
  estimatedProjectRange: { minimum: number; maximum: number; currency: string; estimatedHours: number } | null;
  costFloorPerHour: number | null;
  targetGrossMarginPercent: number | null;
  marginFeasible: boolean | null;
  positioningShare: { minimum: number; maximum: number } | null;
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
    scopeNotes: ["Use the lower half only for a tightly scoped template site with limited pages.", "Custom design, content entry, multilingual setup, integrations, migration and extensive revisions require separate scope.", "Domain, hosting, premium themes/plugins and taxes are excluded unless listed."],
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
    scopeNotes: ["Band assumes a small or standard store; product count, payment/courier integrations and custom checkout materially affect effort.", "Multivendor, wholesale pricing, ERP/CRM integrations, complex inventory and custom plugins need a separate estimate.", "Payment gateway, courier, hosting, paid extensions and content costs are separate."],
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
    scopeNotes: ["Use only for a clearly bounded MVP; authentication, roles, dashboards, APIs and deployment must be enumerated.", "Security-sensitive, regulated, high-availability, multi-tenant or large integrations need a separate discovery estimate.", "Infrastructure, licenses and ongoing support are excluded."],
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
    scopeNotes: ["Lower band fits limited local SEO / a small site; upper band assumes broader technical work and ongoing deliverables.", "Confirm page count, keyword set, content production, link acquisition, reporting and implementation responsibility.", "Do not promise rankings or guaranteed leads; content and link placement costs must be disclosed."],
  },
  {
    service: "technical_seo_audit", label: "One-time technical SEO audit",
    market: "Pakistan", localities: ["Islamabad", "Rawalpindi", "Pakistan"], currency: "PKR",
    minimum: 15000, maximum: 50000, unit: "one_time",
    timeline: { minimum: 3, maximum: 10, unit: "business_days" }, observedAt: "2026-12-19", confidence: "low",
    evidence: [
      { url: "https://visiventro.com/seo/packages/", publisher: "Visiventro", note: "Published one-time SEO audit starting at PKR 15k." },
      { url: "https://hetcodigital.com/services/seo-services/", publisher: "Hetco Digital", note: "Published SEO packages; upper audit band is a cautious planning allowance, not a quoted market average." },
    ],
    scopeNotes: ["Audit-only deliverable: findings, evidence, severity and prioritized recommendations; implementation is separate.", "Large ecommerce sites, international SEO, migrations and log-file analysis need a custom quote."],
  },
];

const INTERNATIONAL: MarketHourlyBenchmark[] = [
  {
    service: "wordpress_business_site", market: "United States", currency: "USD",
    minimum: 40, maximum: 150, segment: "freelancer", confidence: "medium", observedAt: "2026-12-19",
    evidence: [{ url: "https://www.goodtal.com/web-developer/blog/wordpress-developer-cost-usa", publisher: "Goodtal", note: "2026 US freelance WordPress developer guide; broad freelancer band, scope and experience vary." }],
  },
  {
    service: "woocommerce_store", market: "United States", currency: "USD",
    minimum: 65, maximum: 175, segment: "specialist_freelancer", confidence: "medium", observedAt: "2026-12-19",
    evidence: [{ url: "https://projectcostestimator.com/freelance-website-cost", publisher: "Project Cost Estimator", note: "2026 US freelance WooCommerce hourly benchmark; custom-code and platform specialization table." }],
  },
  {
    service: "custom_web_application", market: "United States", currency: "USD",
    minimum: 88, maximum: 218, segment: "freelancer", confidence: "medium", observedAt: "2026-12-19",
    evidence: [{ url: "https://projectcostestimator.com/freelance-website-cost", publisher: "Project Cost Estimator", note: "2026 US custom-code freelance hourly band; not a fixed project quote." }],
  },
  {
    service: "wordpress_business_site", market: "United Kingdom", currency: "GBP",
    minimum: 30, maximum: 80, segment: "freelancer", confidence: "medium", observedAt: "2026-12-19",
    evidence: [
      { url: "https://synmek.com/wordpress-developer-rates-uk", publisher: "Synmek", note: "2026 UK WordPress freelance hourly band; experience and scope vary." },
      { url: "https://bradmcallister.com/blog/freelance-web-developer-cost-uk", publisher: "Brad McAllister", note: "2026 UK freelancer hourly rates and project-cost examples." },
    ],
  },
  {
    service: "woocommerce_store", market: "United Kingdom", currency: "GBP",
    minimum: 50, maximum: 120, segment: "specialist_freelancer", confidence: "low", observedAt: "2026-12-19",
    evidence: [
      { url: "https://synmek.com/wordpress-developer-rates-uk", publisher: "Synmek", note: "UK senior WordPress/WooCommerce specialists and plugin/API specialists; specialist range used as an upper-tier reference." },
      { url: "https://we-dev.uk/ecommerce-website-cost-uk/", publisher: "WE-DEV", note: "UK ecommerce development published hourly and fixed-price examples; provider-specific, not a market average." },
    ],
  },
  {
    service: "custom_web_application", market: "United Kingdom", currency: "GBP",
    minimum: 45, maximum: 110, segment: "mixed_freelancer", confidence: "medium", observedAt: "2026-12-19",
    evidence: [
      { url: "https://poundkit.co.uk/data/uk-freelance-rates/", publisher: "PoundKit", note: "2026 UK software developer hourly benchmark: mid £45–70, senior £70–110." },
      { url: "https://bradmcallister.com/blog/freelance-web-developer-cost-uk", publisher: "Brad McAllister", note: "UK experienced and specialist freelancer hourly rates." },
    ],
  },
];

const TIMELINES: Record<PricingService, PricingBenchmark["timeline"]> = {
  wordpress_business_site: { minimum: 2, maximum: 4, unit: "weeks" },
  woocommerce_store: { minimum: 4, maximum: 6, unit: "weeks" },
  custom_web_application: { minimum: 8, maximum: 12, unit: "weeks" },
  technical_seo_monthly: { minimum: 3, maximum: 6, unit: "months" },
  technical_seo_audit: { minimum: 3, maximum: 10, unit: "business_days" },
};
const DEFAULT_POSITION = { minimumShare: 0.5, maximumShare: 0.75 };

function resolveMarket(location: string): PricingMarket | null {
  const value = location.toLowerCase();
  if (/\b(pakistan|islamabad|rawalpindi|lahore|karachi|peshawar|quetta|faisalabad)\b/.test(value)) return "Pakistan";
  if (/\b(united kingdom|uk|britain|england|scotland|wales|london|manchester|birmingham|bristol)\b/.test(value)) return "United Kingdom";
  if (/\b(united states|usa|u\.s\.|us|new york|california|texas|florida|austin|seattle|chicago|los angeles|san francisco)\b/.test(value)) return "United States";
  return null;
}
function validatePositive(value: number | undefined, label: string, allowZero = false): void {
  if (value !== undefined && (!Number.isFinite(value) || (allowZero ? value < 0 : value <= 0))) {
    throw new Error(`${label} must be a finite ${allowZero ? "non-negative" : "positive"} number.`);
  }
}
function emptySuggestion(input: PricingSuggestionInput, status: PricingSuggestion["status"], warnings: string[]): PricingSuggestion {
  return {
    status, service: input.service, location: input.location.trim(), market: null,
    minimum: null, maximum: null, currency: null, unit: null, suggestedTimeline: null,
    confidence: null, evidence: [], scopeNotes: [], ownerAction: "enter_final_price_and_timeline",
    warnings, deliveryMarket: "Pakistan", pricingBasis: "none",
    localMarketHourlyBenchmark: null, competitiveHourlyRange: null, estimatedProjectRange: null,
    costFloorPerHour: null, targetGrossMarginPercent: input.targetGrossMarginPercent ?? null,
    marginFeasible: null, positioningShare: null,
  };
}

export function suggestMarketPricing(input: PricingSuggestionInput): PricingSuggestion {
  if (typeof input.location !== "string" || !input.location.trim() || input.location.trim().length > 160) {
    throw new Error("A valid client market location is required.");
  }
  validatePositive(input.deliveryCostPerHourInClientCurrency, "deliveryCostPerHourInClientCurrency", true);
  validatePositive(input.overheadPerHourInClientCurrency, "overheadPerHourInClientCurrency", true);
  validatePositive(input.estimatedHours, "estimatedHours");
  const margin = input.targetGrossMarginPercent;
  if (margin !== undefined && (!Number.isFinite(margin) || margin < 0 || margin > 80)) {
    throw new Error("targetGrossMarginPercent must be between 0 and 80.");
  }
  if (input.deliveryCostPerHourInClientCurrency !== undefined && margin === undefined) {
    throw new Error("targetGrossMarginPercent is required when delivery cost is supplied.");
  }
  const position = input.competitivePosition ?? DEFAULT_POSITION;
  if (!Number.isFinite(position.minimumShare) || !Number.isFinite(position.maximumShare) ||
      position.minimumShare <= 0 || position.maximumShare > 1 ||
      position.minimumShare > position.maximumShare) {
    throw new Error("competitivePosition must be ordered shares between 0 and 1.");
  }

  const location = input.location.trim();
  const market = input.clientMarket ?? resolveMarket(location);
  if (!market) return emptySuggestion(input, "unsupported_market", [
    "No reviewed benchmark is configured for this client country. Do not reuse Pakistan rates or silently convert currencies.",
  ]);

  if (market === "Pakistan") {
    const benchmark = BENCHMARKS.find((item) => item.service === input.service);
    if (!benchmark) return emptySuggestion(input, "insufficient_evidence", [
      "There is not enough comparable published evidence for this service. Prepare a scope-first estimate; no price is invented.",
    ]);
    const costFloor = input.deliveryCostPerHourInClientCurrency === undefined ? null :
      (input.deliveryCostPerHourInClientCurrency + (input.overheadPerHourInClientCurrency ?? 0)) / (1 - (margin ?? 0) / 100);
    const min = Math.max(benchmark.minimum, costFloor ?? 0);
    const max = benchmark.maximum;
    const conflict = costFloor !== null && costFloor > max;
    return {
      status: conflict ? "margin_floor_exceeds_market_ceiling" : "suggested",
      service: input.service, location, market, minimum: conflict ? costFloor : min, maximum: max,
      currency: benchmark.currency, unit: benchmark.unit, suggestedTimeline: { ...benchmark.timeline },
      confidence: benchmark.confidence, evidence: benchmark.evidence.map((item) => ({ ...item })),
      scopeNotes: [...benchmark.scopeNotes], ownerAction: "enter_final_price_and_timeline",
      warnings: [
        "Pakistan public provider prices are comparison ranges, not a statistical survey or client budget.",
        "Project total is scope-dependent; owner must enter final price, delivery dates, payment terms and tax treatment.",
        ...(costFloor === null ? ["Profitability cannot be verified until internal delivery cost, overhead and target margin are entered."] : []),
        ...(conflict ? ["The owner-entered cost and margin floor exceeds this local benchmark ceiling; revise scope, costs or target market rather than silently reducing margin."] : []),
      ],
      deliveryMarket: "Pakistan", pricingBasis: "pakistan_local_benchmark",
      localMarketHourlyBenchmark: null, competitiveHourlyRange: null, estimatedProjectRange: null,
      costFloorPerHour: costFloor, targetGrossMarginPercent: margin ?? null,
      marginFeasible: costFloor === null ? null : !conflict, positioningShare: null,
    };
  }

  const benchmark = INTERNATIONAL.find((item) => item.market === market && item.service === input.service);
  if (!benchmark) return emptySuggestion(input, "insufficient_evidence", [
    `No reviewed ${market} benchmark exists for this service. Do not extrapolate WordPress or development rates to SEO/automation/other services.`,
  ]);
  const competitiveMin = benchmark.minimum * position.minimumShare;
  const competitiveMax = benchmark.maximum * position.maximumShare;
  const costFloor = input.deliveryCostPerHourInClientCurrency === undefined ? null :
    (input.deliveryCostPerHourInClientCurrency + (input.overheadPerHourInClientCurrency ?? 0)) / (1 - (margin ?? 0) / 100);
  const suggestedMin = Math.max(competitiveMin, costFloor ?? 0);
  const conflict = costFloor !== null && costFloor > competitiveMax;
  const hourlyMin = conflict ? costFloor : suggestedMin;
  const hourlyMax = competitiveMax;
  const estimatedProjectRange = input.estimatedHours === undefined ? null : {
    minimum: Math.round(hourlyMin * input.estimatedHours * 100) / 100,
    maximum: Math.round(hourlyMax * input.estimatedHours * 100) / 100,
    currency: benchmark.currency, estimatedHours: input.estimatedHours,
  };
  return {
    status: conflict ? "margin_floor_exceeds_market_ceiling" : "suggested",
    service: input.service, location, market,
    minimum: estimatedProjectRange?.minimum ?? hourlyMin,
    maximum: estimatedProjectRange?.maximum ?? hourlyMax,
    currency: benchmark.currency,
    unit: estimatedProjectRange ? "project" : "hour",
    suggestedTimeline: { ...TIMELINES[input.service] },
    confidence: benchmark.confidence, evidence: benchmark.evidence.map((item) => ({ ...item })),
    scopeNotes: [
      "The client-country benchmark is the local freelancer/specialist reference; the suggested competitive band is positioned at the configured share of that local rate, not at full local rates.",
      "The default positioning is 50–75% of the local benchmark. Change the policy only after reviewing win rate, delivery quality and actual costs.",
      "For fixed-price work, provide a realistic estimatedHours value based on scope. Without it, only an hourly range is returned.",
      "This benchmark is not a client budget or willingness-to-pay signal; confirm budget through a legitimate client conversation.",
    ],
    ownerAction: "enter_final_price_and_timeline",
    warnings: [
      "No foreign-exchange conversion is performed. UK estimates remain GBP and US estimates remain USD.",
      "Profit is not guaranteed. Enter actual internal delivery cost, overhead and desired gross margin to calculate a minimum sustainable rate.",
      "Final quote must account for revisions, project management, communication/time-zone overlap, payment fees, tax, risk and scope changes.",
      ...(costFloor === null ? ["Margin check is incomplete until owner-entered internal cost and target gross margin are provided."] : []),
      ...(conflict ? ["Your cost-plus-margin floor exceeds the competitive market ceiling. Do not underprice to force a win; reduce scope, revise the target margin or decline the engagement."] : []),
    ],
    deliveryMarket: "Pakistan", pricingBasis: "client_market_anchor",
    localMarketHourlyBenchmark: { minimum: benchmark.minimum, maximum: benchmark.maximum, currency: benchmark.currency, segment: benchmark.segment },
    competitiveHourlyRange: { minimum: hourlyMin, maximum: hourlyMax, currency: benchmark.currency },
    estimatedProjectRange, costFloorPerHour: costFloor,
    targetGrossMarginPercent: margin ?? null, marginFeasible: costFloor === null ? null : !conflict,
    positioningShare: { minimum: position.minimumShare, maximum: position.maximumShare },
  };
}

export function listPricingBenchmarks(): PricingBenchmark[] {
  return BENCHMARKS.map((item) => ({
    ...item, localities: [...item.localities], timeline: { ...item.timeline },
    evidence: item.evidence.map((source) => ({ ...source })), scopeNotes: [...item.scopeNotes],
  }));
}
export function listInternationalPricingBenchmarks(): MarketHourlyBenchmark[] {
  return INTERNATIONAL.map((item) => ({ ...item, evidence: item.evidence.map((source) => ({ ...source })) }));
}
