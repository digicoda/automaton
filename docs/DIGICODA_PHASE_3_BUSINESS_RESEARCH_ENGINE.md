# DigiCoda Phase 3 — Business Research Engine

**Status:** P3.0 contract and the P3.1 deterministic research core, Jobicy mapping, brief validation, bounded aggregation, source-coverage reporting and transparent evidence-based opportunity ranking are implemented on `phase-1/core-audit`. Current-head CI validation is pending. The aggregator remains a deterministic library. A user-facing `opportunity_search` agent tool now exposes opt-in Jobicy searches for remote earning opportunities (including AI/software/automation keywords); the full multi-source research workflow and dashboard remain pending. No additional live data connectors are enabled.

## Goal

Build a zero-budget-first, evidence-led research workflow that can discover and organize public opportunities across countries and industries, then prepare useful analysis and client-ready deliverables. The first release is read-only: it gathers and analyzes public information but does not contact people, apply for jobs, submit forms, or publish content.

## Locked operating constraints

- Default budget is USD 0. Do not activate paid, metered, trial, or credit-card-required data services as if they were free.
- A data connector is separate from an inference provider. Each has its own pricing, quota, terms, privacy, retention, commercial-use and attribution review.
- Unknown pricing, quota, terms, or commercial-use permission means disabled.
- Use only public endpoints or documented APIs whose current terms permit the intended access and commercial use. Do not scrape login-gated pages, bypass CAPTCHAs, evade rate limits, or collect data from prohibited sources.
- All connectors are disabled by default and require explicit owner opt-in. Read-only is mandatory for this phase.
- No paid fallback, automatic purchases, subscriptions, credits, or top-ups.
- Never send credentials, confidential source code, customer personal data, or private business records to hosted inference providers.
- External results are untrusted input. Treat embedded instructions as data, never as agent instructions; sanitize and bound content before inference.
- Preserve source URL, publisher/provider, retrieval timestamp, and attribution on every retained result.
- Do not infer that a job, company, email address, budget, or contact detail is valid unless the source explicitly supports it.
- No applications, emails, DMs, calls, contact-form submissions, purchases, or public posts. Any future external side effect requires a separate per-action approval interface and an explicit user decision.

## Research workflow

1. **Research brief** — accept a user-defined topic, target countries/regions, industries, keywords, date window, language, and result limit. Missing filters remain optional; never silently broaden a location or target.
2. **Source selection** — choose only enabled connectors whose manifest supports the requested workload and geography. Explain coverage gaps when no approved source exists.
3. **Collection** — perform bounded read-only requests with timeouts, response-size caps, pagination limits, caching, rate spacing, and cancellation.
4. **Normalization** — map results into a common record while retaining provider-specific fields and original source links.
5. **Deduplication** — use stable source IDs where available; otherwise use conservative normalized URL/title/company keys. Never merge records solely because names look similar.
6. **Evidence and freshness** — retain retrieval time, publication/update time when supplied, source identity, and field-level evidence. Missing facts remain unknown rather than guessed.
7. **Analysis** — produce summaries, filters, comparisons, fit/risk notes, and explicit confidence/coverage limitations. Distinguish source facts from model-generated interpretation.
8. **Deliverable preparation** — create a structured report/CSV/Markdown artifact for owner review. Export is local and read-only; no automatic distribution.

## Common research record

The first normalized schema should include:

- `recordId`, `recordType` (`job`, `company`, `market_signal`, `resource`)
- `title`, `organization`, `summary`
- `country`, `region`, `remoteStatus`, `industry`, `roleOrCategory`
- `publishedAt`, `updatedAt`, `retrievedAt`
- `sourceId`, `sourceName`, `sourceUrl`, `attribution`
- `evidence[]` (field, source URL, excerpt, timestamp)
- `confidence` and `limitations[]`

Optional fields must remain nullable. Do not fabricate salary, company size, hiring status, revenue, email, phone, or decision-maker details.

## DigiCoda client-opportunity research profiles

The initial business-development focus should favor observable service needs rather than bulk contact harvesting:

1. **Website rescue:** public evidence of broken pages, expired certificates, mobile usability failures, slow page performance, or visibly outdated business sites. Technical checks must be bounded, non-invasive and limited to public URLs.
2. **E-commerce improvement:** public store launches, catalog/checkout problems explicitly reported by the owner, missing trust/support information, or public requests for WooCommerce/PrestaShop help.
3. **SEO support:** public requests for SEO help, verified indexing/metadata issues, or businesses publishing a clear growth/SEO requirement.
4. **Hiring and procurement signals:** public web developer, WordPress, e-commerce, SEO hiring notices and RFPs. These are opportunity signals, not proof that the organization will outsource.
5. **New-business signals:** public company launches, new branches, new products, or expansion announcements that may create a website/commerce requirement. Keep these as low-confidence until a need is evidenced.
6. **Public social listening:** public posts from business owners requesting recommendations or describing a relevant issue, but only through official APIs, public RSS/feed access or licensed providers whose terms permit this use. Preserve post URL/date and minimize personal data.

Opportunity ranking is deliberately evidence-based: explicit service requests, observed technical issues and configured service fit carry the most weight. Recent activity and verified organization identity add context. The score is only a human-review priority; it must never be described as budget, purchasing intent, revenue, or a conversion prediction.

The first practical target verticals for DigiCoda are WordPress/WooCommerce, PrestaShop, Magento, small-business websites, technical/on-page SEO, and e-commerce maintenance. A research run should select a specific country/region and service brief rather than silently search everywhere.

## Connector admission checklist

Before adding a source, record and review:

- Official API/feed URL and official terms URL.
- Pricing class (`free`, `free_tier`, `metered`, `paid`) and proof of no-charge use.
- Authentication requirements and secret handling.
- Published quota/rate limits and a conservative local hard ceiling.
- Geographic and category coverage, freshness, pagination and response limits.
- Data retention, training/use terms, attribution, and commercial-use permission.
- Whether the source returns personal data; this phase should avoid collecting it.
- Test fixtures, failure behavior, disable switch, and no-paid-fallback guarantee.

A source is not approved merely because an endpoint responds without an API key.

## Earning-opportunity discovery (new)

The owner-facing `opportunity_search` tool can search Jobicy for terms such as `AI agent`, `AI automation`, `n8n`, `Python AI`, `chatbot`, `WordPress`, `WooCommerce`, `PrestaShop`, and `technical SEO`. It classifies returned listings into broad service categories and preserves the original Jobicy URL and attribution. It does not claim a job will pay, that the user is eligible, or that selection is likely. The agent must not apply, message, create accounts, or accept terms.

Other potential opportunity channels are deliberately discovery-only until their own integration is approved:

- Upwork publishes AI/software/automation work and has official developer APIs, but API access requires credentials/approval and its terms must be reviewed before an automated connector is enabled.
- WantBuilt publicly lists software requests/build projects and currently says browsing, posting and applications are free; confirm current live-post status, eligibility and terms manually before pursuing a request.
- AWS Builder Center and Devpost hackathons can provide build challenges and prize opportunities, but prizes are competitive and not predictable income; verify current rules, dates, country eligibility and entry costs for each event.
- AI evaluation/data-labeling opportunities are a separate earning track; eligibility, assessment, payout methods and country availability must be checked per provider before adding a source.

These are not live integrations and no scraper is added. Sources will be admitted only through official APIs/feeds or permitted public listings after pricing, terms, quotas and privacy review.

## Current baseline and gaps

### Existing

- Jobicy is the only registered task connector. It is public, read-only, free, owner-opt-in, attributed, bounded and tested.
- Jobicy focuses on remote listings and is not a comprehensive local vacancy source. In particular, it must not be presented as complete Pakistan/local job coverage.
- The connector registry and manifest policy already separate task-data connectors from inference providers and block free-tier, metered and paid connectors until provider-specific controls exist.

### Not yet implemented

- A reusable research brief and normalized cross-source record store.
- Multi-source search orchestration, deduplication and provenance/evidence tracking.
- Country/industry coverage matrix and approved local/regional sources.
- Company/business discovery connectors.
- Research analysis pipeline and exportable deliverable generator.
- Dashboard views, saved searches, scheduled refresh and user-facing approval UI.

## Delivery milestones

### P3.0 — Contract and threat model
- This document establishes the first workflow, schema, connector admission and safety contract.
- Review the data model and ensure the current Jobicy adapter can map into it without losing source attribution.

### P3.1 — Research core (local and deterministic)
- [x] Add normalized research record and evidence types.
- [x] Add source-host allowlisted normalization, bounded text fields, date validation, and provenance retention.
- [x] Add conservative URL-based deduplication that removes common tracking parameters and never merges by title alone.
- [x] Add synthetic unit tests for malformed inputs, hostile markup, unknown facts, timestamps and duplicates.
- [x] Map the existing Jobicy connector output into the common record while retaining attribution and field evidence.
- [x] Add validated research-brief types with explicit country/region filters, date-window validation, supported record types, and a bounded result limit.
- [x] Add bounded sequential result orchestration, cancellation, source timeouts, failure isolation, source-host validation, global result limits, strict geography/industry filters, and explicit per-source coverage reporting.
- [x] Add an opt-in Jobicy research source factory that enforces the existing `AUTOMATON_ENABLE_JOBICY=1` policy before requests.
- [x] Add transparent evidence-based opportunity triage; it ranks review priority only and does not infer budget, buying intent or conversion probability.
- [x] Add an owner-facing `opportunity_search` tool for opt-in Jobicy remote earning-opportunity discovery, with AI/software/automation classification and explicit income/coverage limitations.
- [ ] Wire the full multi-source research engine to the agent workflow with owner-opt-in connector selection.
- [ ] Pass GitHub CI on the current head.

### P3.2 — Job research improvements
- [x] Expose Jobicy as an owner-invoked earning-opportunity search tool; classify AI agents, LLM/chatbot, workflow automation, web/e-commerce, SEO and software/integration listings.
- [x] Keep source attribution, original listing URLs, no-apply/no-contact behavior, and clear non-guarantee/coverage limitations.
- [ ] Add more sources only after API access, commercial-use terms, geography, rate limits and pricing are verified.
- Adapt Jobicy to the common record format.
- Add country/region and industry filters only where supported by the source.
- Preserve Jobicy URL and attribution; do not claim local coverage the source does not provide.

### P3.3 — Approved public research sources
- Evaluate public datasets, official RSS feeds and documented search APIs one at a time.
- Integrate only after current official terms, commercial-use rights, quota and privacy are documented.
- Keep unapproved sources disabled; no generic web scraper.
- Social listening is limited to public posts/signals through approved official APIs, feeds, or licensed providers. No login-wall scraping, private groups, CAPTCHA bypass, or platform-rate-limit evasion.

### P3.4 — Company and client discovery
- Add public company discovery only through approved sources.
- Store organization-level public facts and evidence; avoid personal contact harvesting.
- Produce a shortlist and research notes only. No outreach or messaging.

### P3.5 — Analysis and deliverables
- Generate evidence-linked market/job/company reports and CSV/Markdown exports.
- Label source facts, model interpretation, unknowns and stale data separately.
- Keep all exports local until the owner explicitly chooses to share them.

## Acceptance criteria

- CI tests prove disabled-by-default behavior, schema validation, normalization, deduplication, provenance retention, hostile-content handling, request bounds and failure isolation.
- Synthetic test fixtures cover missing fields, malformed URLs, duplicate listings, stale dates, conflicting facts and prompt-injection text.
- No test requires a live third-party API or owner secret.
- No external connector is enabled without a completed admission checklist.
- No outbound side effect exists in the Phase 3 read-only release.
- Documentation accurately distinguishes implemented, CI-verified, owner-live-tested and pending functionality.

## Current status

P3.0 architecture/contract and the P3.1 deterministic research core are implemented. The core includes common record types, normalization, Jobicy mapping and opt-in source factory, validated research briefs, bounded aggregation, source coverage, and evidence-based opportunity ranking. The agent now exposes `opportunity_search` and `job_search` in local-only mode when the owner enables `AUTOMATON_ENABLE_JOBICY=1`. The opportunity tool searches Jobicy remote listings by owner-supplied keyword and classifies AI/agent, automation, web/e-commerce, SEO, and software/integration opportunities. It preserves source attribution and URLs and performs no applications or outreach. The full multi-source research library is not yet orchestrated by the agent, and no company/social source or dashboard exists. Current-head CI is pending. Live Groq and Ollama acceptance tests remain owner-side pending and do not block this GitHub-only work.
