# Phase 4 Maturity Addendum — Lead Review and Market Pricing

Date: 2026-12-19

This addendum records a second maturity slice for Phase 4. It supplements the existing client-acquisition workflow without changing its approval or privacy boundaries.

## Lead research and qualification maturity

New module: `src/client-workflow/lead-review.ts`.

The review builder converts the preliminary qualification result into a deterministic internal queue status:

- `research_required`: no verified organization or no retained dated HTTPS evidence.
- `owner_review`: evidence exists but service fit, verification, or score does not meet the proposal-draft threshold.
- `qualified_for_proposal_draft`: verified organization, retained dated HTTPS evidence, score >= 60, and at least one configured service match.

It also returns evidence coverage, blockers, next research actions, and explicit limitations. This is a workflow readiness signal only. It is not a conversion forecast, budget signal, buying-intent claim, contact permission, or authorization to send a message. The existing owner review and approval gates remain mandatory.

## Market pricing guidance

New modules:
- `src/client-workflow/pricing.ts`
- `src/client-workflow/proposal-pricing.ts`

The pricing helper currently contains evidence-backed Pakistan PKR benchmarks for:
- Small business WordPress websites: PKR 30,000–120,000 per project; indicative 2–4 weeks.
- Small/standard WooCommerce stores: PKR 60,000–200,000 per project; indicative 4–6 weeks.
- Bounded custom web applications/MVPs: PKR 200,000–600,000 per project; indicative 8–12 weeks.
- Ongoing technical/SEO retainers: PKR 25,000–90,000 per month; typical planning horizon 3–6 months.
- One-time technical SEO audits: PKR 15,000–50,000; indicative 3–10 business days.

These are public provider/market guide prices, not a statistical survey, guaranteed rates, or client budgets. Confidence is explicitly labelled and scope caveats accompany each range. The dataset is limited to Pakistan; unsupported countries return no price and no currency conversion. Services without comparable evidence return no estimate.

Sources:
- https://rafenthic.com/blog/website-development-price-in-pakistan
- https://coding-agency.com/web-development/
- https://www.diginuance.com/pricing/
- https://msjdigital.agency/woocommerce-website-development-pakistan/
- https://hetcodigital.com/services/seo-services/
- https://khalidmarjan.com/pricing-plan/
- https://devsteem.com/services/seo-services-pakistan/
- https://visiventro.com/seo/packages/

Proposal guidance is stored separately as `marketPricingSuggestion`. It never populates the actual `price` field. The owner must enter the final amount, currency, payment terms, and actual delivery timeline after reviewing scope, effort, risk, taxes, client market, and terms.

## Remaining Phase 4 boundaries

Still gated or deferred:
- Full restricted OS/container sandbox for development execution.
- Browser/commerce end-to-end runners for authenticated or live checkout journeys.
- Real provider executors for email, WhatsApp, applications, publishing, purchases or other external actions. The approval ledger is not itself an integration.
- Full original job-listing extraction where source connectors expose only structured summaries.
- Dashboard and persistent CRM implementation (Phase 6; current CRM PR is a roadmap specification only).
- Owner-side live Ollama/Groq acceptance remains pending until the local machine and credentials are available.

No external provider, paid API, automatic outreach, or production execution is enabled by this addendum.

## Tests added

- Pakistan market range, currency and indicative timeline.
- Unsupported market behavior with no silent currency conversion.
- Proposal price remains null until owner entry.
- Lead review readiness and non-contact authorization boundary.

## Full job-listing text extraction

New module: `src/client-workflow/job-listing.ts`. When the source connector or owner provides the original public listing text, the parser now analyzes up to 12,000 characters in addition to the structured record fields. It preserves the existing explicit-versus-mentioned distinction, reports whether the text was truncated, and never applies or claims qualification automatically. The original listing URL and contents still require human review.
