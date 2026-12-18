# DigiCoda Phase 3 — Business Research Engine

**Status:** P3.0 contract, P3.1 research core, multi-source P3.2/P3.3, first company discovery, local report archive and scheduled saved-search execution are implemented on `phase-1/core-audit`. The local Agent exposes `opportunity_search` with independently opted-in Jobicy, Remotive, GitHub issues and UK Companies House. Latest current-head CI passed on `da49c3ce3927e7ad50db0a909d717f3241d79e3c`: Linux Node 20/22 and Windows Node 22 full suites, typecheck, lint, build, dependency remediation preview, security audit and full-history secret scan. Both Linux and Windows report 64 test files / 1,645 tests passing. Live provider/API acceptance remains separate and has not been performed.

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

- Jobicy is a public, read-only, free, owner-opt-in job source with source attribution. Its public REST API/MCP is designed for remote-job discovery; public listings are published after a short delay and cover a rolling recent window. It is not complete Pakistan/local vacancy coverage.
- Remotive is an independently opted-in public remote-job API source. Its public listings may be delayed by up to 24 hours; the provider advises no more than four API requests per day and blocks excessive request frequency. Automaton hard-caps at four requests per UTC day using a persistent SQLite quota reservation, spaces uncached calls by at least 30 seconds, allows a 45-second source timeout for that spacing plus network time, persists a bounded six-hour cache in SQLite (up to 200 KB per cached query), limits each agent result set to 25 records, preserves source attribution/original links, and never republishes to third-party job boards.
- GitHub public search is an independently opted-in source for open `good first issue` / `help wanted` issues. These are explicitly classified as unpaid portfolio/skill-building opportunities, not jobs or assumed bounties.
- All three sources are read-only, no-key, bounded, source-host validated and independently disabled by default. Jobicy and Remotive results retain source links and attribution; GitHub issues retain repository/issue links.
- The connector registry keeps data-source permissions separate from inference providers and blocks free-tier, metered and paid sources until provider-specific quota and approval controls exist.

### Not yet implemented

- Additional global/company discovery connectors and official public social-listening integrations. Companies House is UK-only; it is not a complete company database.
- Pakistan-local vacancy and task sources with current country eligibility and payout verification.
- Saved searches and scheduled refresh are implemented through local SQLite KV + heartbeat cron; dashboard/approval UI remains pending.
- Persistent report history is implemented in local SQLite KV (50 reports, 200 KB/report cap); JSON/Markdown/CSV text output is available. Direct file downloads/export UI remain pending.
- Live owner acceptance tests for real provider access; synthetic CI tests do not replace live API/account verification.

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
- [x] Wire the full multi-source research engine to the local Agent tool-calling loop with independent owner opt-ins.
- [ ] Pass GitHub CI on the current head.

### P3.2 — Job research improvements
- [x] Expose Jobicy as an owner-invoked earning-opportunity search tool; classify AI agents, LLM/chatbot, workflow automation, web/e-commerce, SEO and software/integration listings.
- [x] Keep source attribution, original listing URLs, no-apply/no-contact behavior, and clear non-guarantee/coverage limitations.
- [x] Add Remotive public API with source attribution, 24-hour freshness caveat, original-link requirement, strict URL allowlisting, bounded response and opt-in.
- [x] Add GitHub public `good first issue` / `help wanted` discovery as a separate unpaid portfolio category; apply API search rate spacing and a short cache.
- [ ] Add more paid-work sources only after API access, commercial-use terms, geography, rate limits and pricing are verified.
- Adapt Jobicy to the common record format.
- Add country/region and industry filters only where supported by the source.
- Preserve Jobicy URL and attribution; do not claim local coverage the source does not provide.

### P3.3 — Approved public research sources
- [x] Evaluate and integrate Remotive public API with required attribution and no third-party job-board redistribution.
- [x] Integrate GitHub public issue search for low-barrier portfolio/experience leads; never represent these as paid work.
- [x] Keep each source disabled by default and independently controlled by an environment opt-in.
- [ ] Add official public RSS/ATS sources after terms, commercial use, quota and privacy review.
- [ ] Add public social signals only through official APIs or licensed feeds; no generic scraper.
- Social listening is limited to public posts/signals through approved official APIs, feeds, or licensed providers. No login-wall scraping, private groups, CAPTCHA bypass, or platform-rate-limit evasion.

### P3.4 — Company and client discovery
- [x] Add UK Companies House public register search behind explicit opt-in and API-key requirement.
- [x] Store organization-level public facts and evidence only; do not collect officer names, personal emails or phone numbers.
- [x] Label registry results as legal-entity discovery, never as proof of trading, website problems, demand, budget or buying intent.
- [ ] Add further jurisdictions only after official API, commercial-use terms, key security, quotas and coverage are verified.
- [ ] Add public social listening only through documented official APIs or licensed feeds. Bluesky full-text search is excluded as a general-purpose bot/search API; RSS is only permitted per publisher terms.

### P3.5 — Analysis and deliverables
- [x] Expose JSON, Markdown and CSV output formats from opportunity_search.
- [x] Preserve source links, attribution, coverage notes, uncertainty, payment and eligibility caveats in Markdown reports.
- [x] Escape CSV fields and neutralize spreadsheet formula-leading cells to reduce CSV injection risk.
- [x] Add bounded local report archive/history with list/read/delete controls in SQLite KV.
- [x] Add saved searches with validated five-field UTC cron schedules and heartbeat-driven refresh (one due search per minute); results are archived locally.
- [ ] Add dashboard report browsing, direct file export, visual coverage summaries and approval UX.
- [x] Keep current tool output read-only; no automatic sharing or distribution.

## Acceptance criteria

- CI tests prove disabled-by-default behavior, schema validation, normalization, deduplication, provenance retention, hostile-content handling, request bounds and failure isolation.
- Synthetic test fixtures cover missing fields, malformed URLs, duplicate listings, stale dates, conflicting facts and prompt-injection text.
- No test requires a live third-party API or owner secret.
- No external connector is enabled without a completed admission checklist.
- No outbound side effect exists in the Phase 3 read-only release.
- Documentation accurately distinguishes implemented, CI-verified, owner-live-tested and pending functionality.

## Current status

P3.0/P3.1 and the multi-source agent integration are implemented on the current branch. `opportunity_search` builds a validated research brief and calls the shared bounded research engine. It can use four independent opt-ins: `AUTOMATON_ENABLE_JOBICY=1`, `AUTOMATON_ENABLE_REMOTIVE=1`, `AUTOMATON_ENABLE_GITHUB_ISSUES=1`, and `AUTOMATON_ENABLE_COMPANIES_HOUSE=1` with `COMPANIES_HOUSE_API_KEY`. The first two discover remote job listings; GitHub discovers beginner-friendly open-source issues strictly as unpaid portfolio opportunities. Results are normalized, deduplicated, source-host validated, date/geography filtered, attributed and returned with per-source coverage and explicit payment/eligibility caveats. No applications, outreach or publishing are performed. This is an Automaton Agent tool available to the local inference tool-call loop; it does not automatically connect the Automaton repository/runtime to the hosted ChatGPT product. Jobicy separately offers an official read-only MCP server at `https://jobicy.com/mcp` and advertises a ChatGPT plugin, subject to ChatGPT directory/workspace availability. UK company discovery, local report archive, saved searches and heartbeat-driven scheduled refresh are now implemented. Further jurisdictions, approved social listening, Pakistan-local task APIs, direct file export UI and dashboard remain pending. The agent tool now supports JSON, Markdown and CSV text output. Current-head CI must pass before this increment is marked verified. Live Groq/Ollama acceptance remains owner-side pending.

## Practical earning paths and Pakistan availability review

This is a research shortlist, not a promise that accounts or tasks are currently open. Re-check eligibility and payout inside the provider before investing time.

| Path | Fit and effort | Pakistan status / guardrail |
|---|---|---|
| Appen Experts | Expert review, software engineering, language/domain expertise; medium entry barrier and qualification process. | Current official site lists software engineering and multiple expert categories, says rates depend on location/skills, supports local-currency withdrawals including Payoneer/AirTM/bank transfer, and says it never charges a join fee. It does not publish a complete Pakistan eligibility list; verify during signup. |
| Clickworker | Small microtasks, data categorization, writing/research; relatively low technical barrier, variable task supply. | Registration is country/workload dependent. Payment options vary by country; verify Payoneer or another supported payout in the account before working. Do not assume Pakistan onboarding is open. |
| Upwork | Higher-value AI automation, WordPress, e-commerce and software contracts; requires portfolio and proposal effort. | Platform access is available in 180+ countries, but most proposals require Connects. The official API approval requirements are high, so keep API integration out of scope; use the platform directly. |
| WantBuilt | Public software requests, short website tasks, AI product builds and ongoing contracts; browse without signup, applications currently free. | Strong manual lead source. No official API was verified, so it is not scraped or auto-ingested. No in-platform escrow/payment guarantee; agree scope, milestones, IP and payment directly before starting. |
| WorkChest | Pakistan-focused service marketplace and public project board for WordPress, web development, SEO and e-commerce. | Manual only; no approved API/feed. Its current homepage says it does not offer escrow/payment protection, while older FAQ wording differs; verify payment arrangements independently before accepting work. |
| ROZEE.PK | Pakistan job board with current IT and web-development listings. | Manual only; no approved API verified. Verify employer, salary, location and experience requirements before applying. |
| GitHub starter issues / possible bounties | Low-cost practice, portfolio proof, references and experience; some issues may mention rewards. | Integrated as an opt-in source. `good first issue` / `help wanted` is unpaid by default. Reward language is flagged only as a possible unverified bounty; inspect sponsor, amount, terms and payout on the original issue. |
| Prolific | Paid research studies, low technical barrier. | Pakistan is not on the current supported participant-country list; do not recommend it as a currently available route. |
| Mindrift | AI evaluation / expert annotation. | Current official eligibility page lists Pakistan among locations where new registrations are not supported; existing accounts may be treated differently. |
| Outlier | AI model evaluation and expert tasks. | Its current official work-location list does not include Pakistan; do not present it as currently eligible from Pakistan. |
| Remotive / Jobicy | Remote contract and employment listings. | Integrated as owner-opt-in read-only sources. A `remote` label is not proof that a Pakistan-based applicant is eligible; verify the exact location requirement and payout terms on the original listing. |

### Other methods worth researching next

- **Pakistan local marketplaces and jobs:** WorkChest currently lists project requests and services relevant to WordPress, SEO and e-commerce, but its current homepage says escrow/payment protection is not offered; its FAQ text is inconsistent, so treat payment as off-platform/unverified. ROZEE.PK has active Pakistan IT/web-development job listings. Both remain manual sources because no approved public API/feed has been verified.\n- **Free skill-building:** DigiSkills is a Government of Pakistan-backed, free online training program with WordPress, SEO, e-commerce, AI/Python, and AI-assisted software-development courses. Training is not income; use it only to strengthen a service portfolio.\n- **WantBuilt project requests:** the current public board shows live website, AI product and software requests. Browsing is open and applications are currently free, but there is no in-platform escrow/payment guarantee. Treat it as a manual lead source until an official permitted API/feed is available; do not scrape or auto-apply.
- **Public employer ATS boards:** Greenhouse, Lever, Ashby and SmartRecruiters expose public job-posting endpoints for a known employer. This is useful for monitoring a curated target-company list, but it does not discover companies by itself. Add only after an owner-approved employer list and each ATS's current terms are reviewed.
- **Small fixed-scope service offers:** use public service requests and RFPs to identify a narrow deliverable such as a WordPress speed audit, broken checkout repair, product-catalog cleanup, AI FAQ assistant, n8n lead-routing workflow, or technical SEO issue report. Prepare a proposal/draft locally; human approval remains mandatory before contact.
- **AI evaluation / data operations:** language evaluation, answer ranking, transcription review, data labeling and software QA can be easier entry points than full software contracts, but availability is project- and country-specific. Never pay a registration fee; verify the official domain and payout terms.
- **Hackathons and challenge prizes:** useful for portfolio and occasional prize opportunities, but competitive and not recurring income. Show them separately from jobs and contracts.
- **Bounties:** only call a task a cash bounty when the original issue/repository clearly states the reward, sponsor, eligibility, acceptance criteria and payout conditions. GitHub labels such as `good first issue` or `help wanted` are not proof of payment.

### Connector opt-ins

Set only the sources you have reviewed and want to use, then restart Automaton:

- `AUTOMATON_ENABLE_JOBICY=1` — Jobicy remote jobs.
- `AUTOMATON_ENABLE_REMOTIVE=1` — Remotive remote jobs.
- `AUTOMATON_ENABLE_GITHUB_ISSUES=1` — GitHub starter issues and possible reward mentions.
- `AUTOMATON_ENABLE_COMPANIES_HOUSE=1` plus `COMPANIES_HOUSE_API_KEY` — UK legal-entity search; register an API key through the official Companies House Developer Hub and keep it only in the local environment, never in the repository.

All are off by default. `opportunity_search` supports `archiveAction=save|list|read|delete` and `savedSearchAction=save|list|delete`. Saved schedules use five-field cron expressions in UTC and are refreshed by the heartbeat only while Automaton is running; at most one saved search is executed per heartbeat minute. Reports are retained locally in SQLite KV, with a 50-report rolling limit and a 200 KB per-report cap. No reports are uploaded or shared automatically. The agent tool is exposed only in local-only mode through the Automaton inference tool-call loop. It is not a connection from the Automaton process into the hosted ChatGPT app.

### ChatGPT / MCP distinction

Jobicy independently hosts a public read-only MCP endpoint at `https://jobicy.com/mcp` and documents a ChatGPT plugin/connector route, subject to directory and workspace availability. This is a separate direct Jobicy-to-ChatGPT connection. DigiCoda's own `opportunity_search` tool integrates the research engine into Automaton's local agent; it does not make the private/local Automaton runtime callable from ChatGPT. A future ChatGPT-to-Automaton bridge would require a separately secured, authenticated, owner-controlled remote MCP/API gateway and must not expose the local workspace or credentials.

### Explicitly excluded from automated collection

- Upwork API: current official access requirements are too restrictive for this project and the official support page says the API is for personal/internal use, not commercial use.
- Arbeitnow API: free unauthenticated endpoint exists, but its current documentation says commercial use requires contacting the provider first. Do not enable until written permission/terms are obtained.
- Social network scraping, private groups, login-gated sources, CAPTCHA bypass and any platform that prohibits automated extraction.
- Microtask/AI-training sources whose Pakistan eligibility or payment support cannot be verified from current official provider material.