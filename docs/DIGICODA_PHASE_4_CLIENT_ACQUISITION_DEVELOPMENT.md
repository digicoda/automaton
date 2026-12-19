# DigiCoda Automaton — Phase 4: Client Acquisition & Development

## Purpose

Phase 4 converts evidence from the Phase 3 Business Research Engine into a controlled client workflow: qualify leads, prepare a public-fact research brief, draft proposals, plan delivery tasks, and preserve explicit owner approval boundaries. It does not send messages, apply to platforms, publish content, purchase services, or execute client work automatically.

## Architecture and integration

- **Phase 2 inference policy:** general/unclassified, coding, and development workloads remain local. Hosted free providers are not used for confidential client information, code, credentials, or private project files. No paid fallback is introduced.
- **Phase 3 research:** consume normalized `ResearchRecord` data and retained evidence/source attribution. Do not duplicate opportunity discovery or infer missing country, budget, buying intent, or payment eligibility.
- **Phase 4 workflow:** deterministic lead qualification, proposal drafting, project task planning, an exact-payload approval ledger, and an owner-controlled skills registry with local AI skill/job gap analysis.
- **Phase 6 readiness:** workflow types are UI-independent so a future desktop/web dashboard can present leads, proposals, tasks, and pending approvals.

## Workstreams

| ID | Workstream | Status |
|---|---|---|
| 4.1 | Lead intake and Phase 3 record reuse | Initial library API implemented |
| 4.2 | Evidence-based lead qualification and service matching | Evidence-gated triage plus review queue, blockers and next actions implemented; owner review remains required |
| 4.3 | Client research brief from retained public evidence | Evidence-only brief builder implemented; source/date review required |
| 4.4 | WordPress, WooCommerce, PrestaShop, Magento, web and SEO service matching | Initial configurable keyword matching; human review required |
| 4.4a | Owner-managed DigiCoda skill inventory | Local CRUD API and agent tool implemented |
| 4.4b | AI assessment of learning depth and AI-assistable tasks | Local-only inference and schema validation implemented |
| 4.4c | Job-to-skill matching and AI gap suggestions | Evidence-backed structured extraction for 24 skill families, explicit-vs-mentioned classification, keyword shortlist plus optional local AI analysis for up to five jobs/search |
| 4.5 | Proposal and quotation drafts | Validated draft builder plus source-backed Pakistan/US/UK market guidance; final price, terms and delivery dates remain owner-entered |
| 4.6 | Email/WhatsApp/platform communication drafts | Draft-only templates implemented; no sending |
| 4.7 | Project milestones and task planning | Sequential task planner and persisted project lifecycle implemented; owner approval required before project creation |
| 4.8 | Safe development workspace and restricted execution | Reuse Phase 1 local workspace; deeper sandbox remains pending |
| 4.9 | QA/test and delivery checklist integration | Service checklists, evidence-backed release gate and bounded static snapshot checks implemented; browser/commerce end-to-end tests on a real test store remain pending |
| 4.10 | Exact-payload, expiring, one-time approval ledger | Initial library API; not yet wired to external action executors |
| 4.11 | Local persistence, exports and audit history | Bounded lead/proposal persistence and audit event storage implemented |
| 4.12 | Provider/source integration and reliability | No new external provider enabled |
| 4.13 | Documentation, security and commercial readiness | Scope, security boundaries and maturity addendum documented |\n| 4.14 | Client-market pricing and profit-floor guidance | Pakistan PKR benchmarks plus US USD / UK GBP reference bands; configurable offshore positioning and owner-entered cost-plus margin floor; source-limited categories return no estimate |

## Safety invariants

1. Lead scores are review-priority indicators only, not predictions of conversion or willingness to pay. Optional positive signals are counted only when the caller supplies matching retained evidence-field names.
2. Do not infer budgets, revenue, personal contacts, decision-makers, or purchase intent.
3. Service matching is a deterministic keyword hint, not an autonomous diagnosis.
4. Proposal prices are absent unless explicitly supplied by the owner. Source-backed market ranges may be shown as advisory comparisons, but are never copied into the actual quote; unsupported markets/services return no estimate.
5. Every proposal remains a draft and requires owner review of scope, assumptions, exclusions, taxes, IP, payment terms, and acceptance criteria.
6. External actions require an approval request bound to a stable digest of the exact payload. Approval expires after 15 minutes and can be consumed once.
7. The approval ledger does not itself send, publish, apply, purchase, or execute anything. A future executor must consume the approval immediately before the side effect and must re-check the exact payload.
8. No secrets or client payloads are stored in the approval ledger; only a SHA-256 digest and bounded summary are persisted.
9. Keep client secrets, private files, source code, and credentials local. Hosted free inference must not receive them.
10. No new paid API, scraping, login-wall access, or unapproved connector is added.

## Implemented modules

- `src/client-workflow/lead.ts`: deterministic configured-service matching and evidence-aware lead qualification.\n- `src/client-workflow/lead-review.ts`: evidence-gated review queue status, coverage, blockers and next-step recommendations.\n- `src/client-workflow/pricing.ts` and `proposal-pricing.ts`: client-country market benchmarks, offshore positioning range, owner-entered cost-plus margin floor, and proposal integration that leaves the final quote untouched.\n- `src/client-workflow/job-listing.ts`: optional bounded full-listing text parser with truncation reporting and explicit-vs-mentioned skill evidence.
- `src/client-workflow/proposal.ts`: validated proposal draft and sequential milestone/QA task plan.
- `src/client-workflow/client-brief.ts`: source-backed client brief that retains only dated HTTPS evidence and lists unknowns explicitly.
- `src/client-workflow/communication.ts`: email, WhatsApp and platform application drafts with no recipient resolution or send capability.
- `src/client-workflow/repository.ts`: bounded local lead/proposal persistence and capped workflow audit events using the existing KV interface.
- `src/client-workflow/qa.ts`: service-aware delivery QA checklists plus evidence-backed QA outcomes and a release-readiness gate; checklist generation does not claim tests were executed.
- `src/client-workflow/qa-runner.ts`: bounded static checks over owner-supplied snapshots only; no file access, network, shell, browser automation or production mutation. Unsupported commerce/live checks remain blocked for manual verification.
- `src/client-workflow/job-requirements.ts`: deterministic structured extraction of 24 web/AI/e-commerce/SEO/testing skill families with field-level evidence and explicit-versus-mentioned distinction; missing text is not treated as a gap.
- `src/client-workflow/project.ts`: bounded persisted project/task lifecycle with dependency enforcement, blocker tracking, explicit owner approval before project creation, and a final-QA completion gate tied to QA release readiness.
- `src/client-workflow/skills.ts`: custom skill registry, local AI skill assessments, job-skill gap analysis and conservative keyword matching.
- `src/agent/tools.ts`: `manage_digicoda_skills` agent tool exposes skill add/list/update/remove/assessment and job-fit actions.
- `src/connectors/opportunities.ts`: job research includes a skill keyword shortlist; optional AI gap analysis is capped at five jobs and uses local inference only.
- `src/client-workflow/approval.ts`: expiring one-time exact-payload approval ledger plus an approval-aware executor wrapper; payloads must be JSON-safe, approvals are consumed before side effects, and failed actions require a fresh approval.
- Corresponding unit tests cover evidence boundaries, unknown facts, no invented price, milestone validation, task dependencies, message draft-only behavior, bounded persistence, payload tampering, expiry, replay prevention, unsafe payload rejection, structured job extraction, and static QA snapshot boundaries.

## Not yet complete / release boundaries

The first implementation slice is not the whole Phase 4. Source-backed briefs, communication drafts, bounded lead/proposal/project persistence, and a capped audit event stream are implemented. Additional real environment/service-specific QA runners (particularly commerce checkout and live browser journeys), wiring real external action providers into the approval-aware executor, and dashboard screens remain open. Static QA checks are limited to supplied snapshots and must not be described as full site audits. No external side effect is currently exposed through these modules. The local owner must still run the live Ollama/Groq acceptance checks when their machine and credentials are available.

## Acceptance criteria

- TypeScript typecheck, ESLint, build, and full Vitest suite pass on the exact PR head.
- Tests cover deterministic evidence boundaries, unknown facts, no invented price, invalid proposal fields, one-time approval payload binding, skill CRUD and local AI assessment, job-skill matching, project dependency/owner-approval gates, and evidence-backed QA release readiness.
- Existing Phase 1–3 tests remain green.
- No paid service, new data connector, automatic outreach, or repository merge is introduced.
