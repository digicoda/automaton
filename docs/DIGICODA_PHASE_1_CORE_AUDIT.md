# DigiCoda Automaton — Phase 1 Core Audit

**Branch:** `phase-1/core-audit`  
**Audit baseline:** `main`  
**Current status (2026-12-17):** Phase 0 technical quality gate and Phase 1 local-first core validation passed on `phase-1/core-audit`. Commercial distribution still requires distribution-specific LGPL review; later roadmap deliverables are explicitly not claimed as complete.

> **Document maintenance note:** Sections titled "Confirmed findings from the current source", "Phase 1 work plan", and the earlier "Quality-gate status" table below are the original pre-implementation audit baseline. They are historical findings, not the current state. The authoritative completion evidence is the final section "2026-12-17 — Phase 0 / Phase 1 verification" and the linked successful CI #118. Later Phase 2 changes are recorded separately in `docs/DIGICODA_PHASE_2_FREE_AI_INFRASTRUCTURE.md`.

## Phase 1 residual product/release boundaries

The Phase 1 engineering gate is validated, but these safeguards and deliverables must not be confused with complete product UI or production packaging:

- Remote side effects require both the process-level remote gate and an exact tool-name allowlist via `AUTOMATON_APPROVED_REMOTE_TOOLS`. This is a safer interim control, not an interactive approval UI. Keep remote mode disabled until the dedicated per-action approval interface is implemented and tested.
- The local workspace is restricted file access, not a full OS/container sandbox for running untrusted code. No arbitrary shell/code execution should be enabled in local mode.
- Local wallet identity compatibility files still exist. They are not registered, funded, or used for transactions in local-only mode; protect them with user-account permissions and never fund them.
- Windows and Ubuntu build/test compatibility is validated by CI; user-facing automatic installers are not yet delivered.
- Tauri desktop app and React local dashboard are later Phase 6 deliverables.
- Commercial distribution still needs packaging-specific LGPL-3.0-only review and preservation of upstream/third-party notices.
- The public repository exposes its full reachable Git history and commit metadata; secret scanning does not remove author metadata.


## Scope and non-negotiable constraints

- Preserve the upstream Automaton agent loop, memory, skills, policy, and other reusable core capabilities where practical.
- Make local-first operation the default, with Ollama as the default inference provider.
- No paid API fallback, wallet funding, purchases, transfers, self-replication, or external publishing without explicit creator approval.
- Keep Windows and Ubuntu/Linux support in scope; desktop application and local web dashboard remain required roadmap deliverables.
- Social Agent repository/integration is explicitly out of scope.
- Keep upstream MIT license and copyright notices intact. DigiCoda changes must not be represented as exclusive ownership of upstream code.

## Confirmed findings from the current source

### Startup is Conway-dependent

- `src/index.ts` imports Conway wallet/provisioning, Conway client, and Conway inference modules directly.
- Runtime startup currently requires a Conway API key and exits when it is absent.
- Startup creates a Conway client and attempts one-time identity registration.
- State-repository initialization is coupled to the Conway client.
- Heartbeat and agent-loop interfaces receive the Conway client.

### Financial actions are not disabled by default

- Startup invokes `bootstrapTopup` and attempts to obtain a minimum credit top-up through USDC.
- Wallet and chain identity are initialized during runtime startup.
- The repository includes treasury/spend policy and on-chain/replication capabilities that need an explicit deny-by-default boundary for the DigiCoda product.

### Paid inference remains the default path

- `DEFAULT_MODEL_STRATEGY_CONFIG` uses `gpt-5.2`, `gpt-5-mini`, and enables model fallback.
- `src/conway/inference.ts` routes unknown/unregistered model IDs to Conway.
- Ollama support exists, but it is not the default and is not sufficient by itself to guarantee zero paid-provider fallback.

### CI currently masks important failures

- CI treats test timeout exit code 124 as success.
- Security audit uses `pnpm audit --audit-level=high || true`, so high-severity findings do not fail CI.
- These behaviors must be corrected before the project can claim a passing quality gate.

### Build and package baseline

- Root package declares pnpm 10.28.1 and Node.js >=20.
- TypeScript strict mode is enabled.
- Workspace includes `packages/*`.
- Root package declares MIT; preserve all upstream notices.
- A full inventory of lockfiles, dependencies, test coverage, licenses, and security findings remains outstanding.

## Phase 1 work plan

1. Map every runtime dependency on Conway API, wallet/provisioning, credit balance, top-up, on-chain transactions, replication, and external services.
2. Define a provider-neutral local runtime contract; keep Conway adapters isolated and opt-in.
3. Add explicit local-first configuration and fail-closed paid-provider behavior.
4. Make financial and irreversible capabilities disabled by default and require creator approval at the policy boundary.
5. Separate local state versioning from Conway infrastructure.
6. Correct CI so timeouts, test failures, and high-severity dependency audit findings are visible failures.
7. Add tests for no-key local startup, Ollama routing, no paid fallback, and disabled financial actions.
8. Run build, typecheck, tests, dependency audit, and license inventory; record exact results.

## Quality-gate status

| Gate | Status |
|---|---|
| Private repository access | Verified |
| Isolated development branch | Created |
| Initial startup/dependency audit | In progress |
| Complete security review | Not yet run |
| Dependency/license inventory | Not yet run |
| Build/typecheck | Not yet run in this environment |
| Test suite | Not yet run in this environment |
| Windows installer validation | Pending |
| Ubuntu installer validation | Pending |
| Desktop/Web UI validation | Pending |

No claim of build or test success is made until those commands have actually run in a reproducible environment.


## Latest development progress (2026-12-16)

### Added on `phase-1/core-audit`

- `src/inference/provider-routing.ts`: deterministic provider-selection policy. It chooses a configured free API only when positive quota is known, otherwise Ollama, and only then a paid API when owner enablement, per-run approval, and a sufficient known budget are all present. Unknown quota is never treated as free.
- `src/inference/provider-routing.test.ts`: unit tests for free-first priority, Ollama fallback, paid approval/budget gates, unknown quota, and no-provider behavior.

- `src/inference/openrouter-quota.ts`: persistent SQLite quota ledger with account-reported daily usage synchronization, daily request enforcement, rolling 60-second rate limiting, and pre-request reservations (failed model attempts count against quota).
- `src/conway/inference.ts`: live Free API → Ollama path using OpenRouter's free-only `openrouter/free` router. It requires an environment key and explicit external-inference opt-in, reads authoritative quota metadata from `GET /api/v1/key`, fails closed when quota cannot be verified, disables HTTP retries so one quota reservation equals one free-model attempt, and never routes this path to paid models.
- `src/conway/inference-openrouter.test.ts` and `src/inference/openrouter-quota.test.ts`: runtime routing, quota-exhaustion, metadata-failure fallback, persistence, and quota-window tests added. These tests are not yet executed in CI.

- `src/inference/types.ts`: registered `qwen2.5:3b` as an enabled, zero-cost Ollama model. Without this registry entry, the strict registry-based inference resolver would reject the default model before reaching Ollama.
- `src/inference/ollama-health.ts` and `src/inference/ollama-health.test.ts`: local-only startup now rejects remote Ollama URLs, checks the local `/api/tags` endpoint, and fails early with an actionable `ollama pull` instruction if the configured model is missing.
- `src/index.ts`: runs the Ollama readiness check before starting the agent loop in local-only mode.
- The quota SQLite file is restricted to owner read/write permissions where supported; on Windows, the containing user profile directory and OS ACL remain the access boundary.
- `docs/PROVIDER_AND_CONNECTOR_POLICY.md`: separates AI inference providers from task connectors such as job search, business/client research, search/news, and code-hosting APIs. Requires each connector to declare quota, pricing, data use, retention, rate limits, and commercial terms.
- `.github/workflows/ci.yml`: removed the behavior that treated test timeouts as success; high/critical dependency audit findings now fail the audit job.

### Important implementation boundary

The provider selector is an initial tested-by-design policy module, but it is **not yet wired into the live inference client or task execution runtime**. No provider credentials were added and no external API was enabled. The next implementation step is to add provider configuration/secret storage and connect the selector to inference and task-connector dispatch without breaking existing core interfaces.

### Validation

GitHub Actions run lookup for the latest CI workflow commit did not return a workflow run, so build, typecheck, unit-test, and dependency-audit results are still **unverified**. Do not treat the presence of test files as a passing test run.


## 2026-12-16 follow-up

- Corrected the provider-routing budget test so the assertion is syntactically valid and added coverage for disabled free providers and the rule that paid providers must not displace an eligible local Ollama provider.
- Corrected CI setup order: install the pinned pnpm version before Node setup; removed an invalid Vitest `--grep` invocation; the complete Vitest suite remains the test gate.
- Dependency audit remains a blocking CI gate for high/critical advisories.
- GitHub Actions has not returned a workflow run for the latest branch commits. Therefore build, typecheck, test, and dependency-audit status remains **unverified**; no passing result is claimed.
- Further source review confirms the current runtime still defaults to a paid model ID and resolves unknown model IDs to the Conway backend. Startup also still requires Conway credentials and constructs a wallet/Conway client. The new provider selector is not yet wired into live inference.
- Do not switch the default model by changing a model string alone: the runtime's current model registry, backend resolution, tool support, wallet identity, heartbeat and agent-loop interfaces are coupled to Conway. Implement local-first startup as a deliberate adapter/runtime refactor with tests, not a superficial default change.
- Next blocking implementation work: introduce a provider-neutral inference boundary, add an explicit Ollama local model configuration, prevent unknown providers from resolving to Conway, and decouple local startup from Conway wallet/provisioning/top-up. Preserve existing agent-loop contracts while doing so.


## 2026-12-16 implementation update — local-first inference and spend safety

Implemented on `phase-1/core-audit`:

- New setup defaults now select `qwen2.5:3b` through Ollama at `http://localhost:11434`; the legacy paid defaults are migrated to the local model when paid inference has not been explicitly enabled.
- The unified inference registry now prioritizes the local provider, ships remote providers disabled, and requires both persistent owner enablement (`allowPaidInference`) and per-run approval (`AUTOMATON_APPROVE_PAID_INFERENCE=1`) before any remote provider is eligible.
- Partial custom provider configuration is merged with built-ins so it cannot accidentally remove the local Ollama route.
- The legacy inference resolver now treats the model registry as authoritative and rejects unknown/unavailable providers instead of silently routing to Conway. Conway inference is explicitly rejected by this path.
- The inference router now checks configured local/zero-cost models before paid routing-matrix candidates.
- Automatic USDC-to-credit purchases have been removed from startup, the agent loop, sandbox retry, and the USDC heartbeat task. The heartbeat balance check is read-only. Manual payment tools remain a separate capability and still need a dedicated approval gate before they can be considered production-safe.
- Conway credentials are no longer copied into the OpenAI provider environment as an implicit fallback.

Validation still outstanding:
- New Vitest coverage was added for provider resolution and remote-provider approval gates, but tests/typecheck/build have not yet been executed in GitHub Actions.
- Local-only startup has been decoupled from Conway credentials and remote registration/provisioning. A local wallet identity is still initialized for upstream type compatibility, but local-only startup does not register it or authorize transactions.
- OpenRouter free inference is now implemented in the live inference client behind explicit `OPENROUTER_API_KEY` plus `AUTOMATON_ENABLE_OPENROUTER_FREE=1` opt-in. It verifies the provider's live free quota, reserves each model request in a persistent SQLite ledger, enforces the daily allowance and rolling 60-second request limit, and falls back only to Ollama.
- Task-specific external connectors (job search, client hunting, research/search/news, and code-hosting APIs) are still not wired into runtime. Each needs its own verified pricing, quota, data-use and terms adapter before activation.
- Targeted validation performed in the available isolated runtime: strict TypeScript compile passed for the new Ollama health and provider-selection modules; runtime checks passed for loopback-only URL enforcement, installed/missing model detection, Free API-before-Ollama selection, and Ollama fallback. The quota SQL schema/upsert/reconciliation statements also passed a SQLite execution check.
- Full repository `pnpm typecheck`, `pnpm build`, complete Vitest suite, native `better-sqlite3` runtime tests, and dependency audit remain unverified. GitHub Actions returned no workflow runs or status checks for the latest feature-branch commit, and this environment cannot access the user's local PC or the private repository's build workspace. The CI workflow now also includes `workflow_dispatch` for manual validation once Actions is available.
- Do not treat Phase 0 quality gate as passed until the complete repository checks execute successfully on the branch.


## Local-only startup implementation

- New setup now asks before provisioning or contacting Conway. The default answer keeps the installation local-only and skips the provisioning request.
- Local-only startup no longer requires a Conway API key. It uses a fail-closed disabled Conway adapter, skips remote identity registration, remote state-repository initialization, social relay setup, and remote heartbeat jobs.
- Local-only mode disables Conway, financial, VM, replication, self-modification, Git-push and registry tool categories, and skips the Conway-backed orchestrator/funding subsystem.
- The agent loop no longer polls Conway credits/USDC in local-only mode. It uses a local-mode status and local Ollama inference without inventing a provider-credit balance in the agent prompt.
- Explicit remote mode remains available during setup, but remote inference still requires separate paid-provider enablement and one-run approval. Conway inference itself remains disabled in the direct inference adapter.
- Wallet identity is still generated locally because the upstream identity and agent-loop contracts require a chain identity. Local-only mode does not register it or use it to spend funds.


- Local-only setup now validates that the configured Ollama model is actually discoverable before starting the agent loop; if missing, it stops with the exact `ollama pull` command instead of attempting a paid fallback.
- Financial, replication, and self-modification tool categories are hard-disabled until a dedicated per-action approval workflow exists.
- The legacy setup migration treats remote inference as enabled only when both `localOnly: false` and `allowPaidInference: true` are explicitly persisted.


## Local-only implementation boundaries and current validation

- Setup now defaults to local-only and skips Conway provisioning unless the user opts in.
- To permit remote infrastructure actions for one process run, the operator must start the process with `AUTOMATON_APPROVE_REMOTE_ACTIONS=1` and set `localOnly: false`. Credentials alone do not enable these tools.
- Financial, transfer, x402, replication, self-modification, and skill mutation tools remain blocked. There is not yet a per-action approval UI, so these capabilities stay unavailable.
- Local-only mode currently disables remote VM, Git, registry and orchestration actions. A restricted local workspace/file-editing execution layer is still required before the agent can perform full autonomous coding locally.
- The wallet keypair is still generated/stored locally because upstream identity types require a chain identity; local-only mode does not register it or use it for transactions.
- Free hosted inference and task APIs are not yet activated. They need explicit quota accounting, provider-specific privacy/retention review and commercial-use verification before they can be preferred over Ollama.
- CI has not reported a run or status for the branch commits. Added tests, TypeScript checks, build and dependency audit therefore remain **unverified**. No successful test result is claimed.


- A restricted local workspace has now been added for local-only mode. It exposes only list/read/write text-file tools under `~/.automaton/workspace`, caps individual files at 1 MiB, rejects absolute paths, traversal and symlinks, and applies private directory/file permissions. It does not expose a host shell, arbitrary filesystem access, deletion, Git push, or VM execution.


## 2026-12-16 runtime cancellation fix

- Live source review found that InferenceRouter created an AbortController for per-task timeouts, but ResilientHttpClient replaced the supplied signal with its own timeout signal. As a result, the router's task timeout did not actually cancel an in-flight HTTP inference request.
- Updated ResilientHttpClient to compose caller cancellation with its internal request timeout. A caller cancellation is authoritative and is not retried; already-aborted requests are rejected before network I/O.
- Added src/conway/http-client.test.ts covering signal propagation, cancellation without retry, and pre-aborted requests.
- Targeted strict TypeScript compilation of the updated HTTP client passed in an isolated validation workspace. A Node runtime check passed for in-flight cancellation, no retry after caller abort, and no request for a pre-aborted signal.
- This is targeted validation only. The repository-wide typecheck/build/test suite and dependency audit are still pending; the GitHub Actions API currently returns zero workflow runs and no workflow metadata is exposed through the connected GitHub read surface.

- Follow-up integration review verified that adding cancellation support to the HTTP layer alone was insufficient: the inference client had not been forwarding the router's signal. Added `signal?: AbortSignal` to `InferenceOptions`, propagated it through OpenRouter quota checks, OpenRouter/Ollama chat completions, and Anthropic requests, and made free-provider fallback rethrow caller cancellation rather than starting a second request. Added an inference-client regression test for cancellation reaching Ollama.

- A further failure-mode review found that OpenRouter and Ollama shared one HTTP circuit breaker. Repeated hosted API failures could therefore open the shared circuit and block the local fallback too. The hosted free-provider metadata/completion calls now use a separate circuit breaker from Ollama, with a regression test that simulates repeated OpenRouter network failures and confirms local inference continues.
- Targeted Node runtime validation also passed for the circuit isolation behavior: repeated hosted-provider failures opened the remote client circuit while an independently configured loopback client remained usable.
- Added a regression test for cancellation during OpenRouter quota verification; an aborted task now exits immediately instead of silently launching a local fallback request after cancellation.
- Caller-triggered cancellation is now excluded from HTTP circuit-breaker failure counts; regression assertions confirm cancelling a request neither increments failures nor opens the provider circuit.


## Task connector implementation update — 2026-12-16

- Added a provider-neutral task connector manifest and registry, separate from LLM inference provider routing.
- Added pricing/authentication/workload metadata and a strict allow policy: only public, free, read-only connectors with explicit owner opt-in can be exposed. Free-tier, metered, and paid task connectors remain blocked until quota ledgers and per-action approvals exist.
- Integrated Jobicy's public remote Jobs API as a read-only `job_search` tool in local-only runtime. It requires `AUTOMATON_ENABLE_JOBICY=1`, uses no API key or Authorization header, and never calls the commercial ATS-link endpoint.
- Job search supports keyword/tag, geo, industry, level, employment type, employer slug, sort order, cursor pagination, and single-job lookup. A single-job ID cannot be combined with feed filters.
- Added response-size and body-read timeout bounds, HTML-to-text cleanup, strict Jobicy URL host validation, per-process request serialization, one-second request spacing, short-lived response caching, bounded 429 Retry-After retries, and Jobicy source attribution.
- Added registry policy tests and additional Jobicy employer/single-job validation tests.
- Verified the connector contract against Jobicy's current official API documentation: public access is free and keyless; public listing URLs must retain Jobicy attribution; optional commercial API can incur per-job charges and is not used. The API feed covers a rolling seven-day publication window; disappearance from the feed does not prove a listing is closed.
- Connector remains disabled by default. Windows PowerShell opt-in: `$env:AUTOMATON_ENABLE_JOBICY = "1"`; Ubuntu/Linux: `export AUTOMATON_ENABLE_JOBICY=1`.
- The API provides global remote vacancies; it is not a comprehensive Pakistan-only local vacancy source. No automatic job application, outreach, email, or personal-data submission is implemented.
- Validation limitation: GitHub Actions reports zero workflow runs/status checks for the current private-repository branch. Full repository typecheck, build, Vitest, native SQLite tests, and dependency audit remain unverified. Do not mark the Phase 0 quality gate passed or merge until these validations succeed.


### Connector manifest completeness

- Jobicy's connector manifest now records its API and terms URLs, free pricing, no-auth requirement, 30 requests/second provider ceiling, recommended maximum of one scheduled sync per hour, 100-record provider page ceiling, attribution and retention requirements, commercial-use permission, and explicit prohibition on sending sensitive data.
- Automaton's implementation intentionally remains more conservative than the provider's maximum: 25 results per request and at least one second between requests.
- Jobicy response normalization now preserves industry labels, feed freshness metadata, and `hasMore` alongside the opaque cursor.
- Isolated strict TypeScript compilation and policy behavior checks passed for the task-connector policy module. This is not a full repository typecheck or test-suite pass.

## Follow-up hardening — inference resource lifecycle (2026-12-16)

- Added an optional `InferenceClient.close()` lifecycle method.
- The OpenRouter quota SQLite ledger is now closed idempotently when the inference client is closed.
- The main runtime's SIGINT/SIGTERM shutdown path closes the inference client before closing the primary state database.
- OpenRouter inference tests now track and close each client before deleting temporary quota databases. This avoids leaked SQLite handles/WAL files and improves reliability on Windows as well as Linux.
- Added a regression test that calls close twice to verify shutdown cleanup is idempotent.

Validation status at commit `ed611e569148bb051b0e09a9c4c8768ef3d74017`: repository CI had not yet reported a run. The repository owner has since enabled fork pull-request workflows and confirmed read-only repository/package workflow permissions in GitHub Settings. A follow-up push is being made to verify that the CI workflow now starts. This lifecycle change is not claimed as fully tested until the repository CI and native SQLite test suite execute successfully.


## 2026-12-16 CI verification follow-up — not yet passed

Latest reviewed development commit: `fd39c2ede9aece183e84f798897aa8339f2a7fb1`.

- GitHub Actions is now running on both push and pull-request events.
- On the reviewed run, dependency installation, TypeScript type-check, and production build completed successfully on Node.js 20 and 22.
- The complete Vitest suite remained in progress at the time of this review; no passing test result is claimed.
- The high/critical dependency audit still fails with 50 reported advisories (5 critical, 21 high, 22 moderate, 2 low). The audit gate has not been weakened or bypassed.
- Test-only changes explicitly opt mocked remote-provider tests into the approval gates. Runtime deny-by-default policy remains in place.
- CI's test step now uses the job-level 10-minute timeout rather than an inner five-minute shell timeout.
- Dependency remediation is blocked until a compatible, reproducible dependency update and regenerated pnpm lockfile can be produced and validated. Do not hand-edit package versions without regenerating and verifying the lockfile.
- The audit also identified a documentation/code drift: older sections above describe earlier implementation states. Reconcile the complete document against the current source before Phase 1 sign-off.

### Remaining Phase 0 / Phase 1 exit criteria

- Complete Vitest suite passes on Node.js 20 and 22 with no timeout or skipped security tests.
- High and critical dependency advisories are remediated or individually documented with a justified, approved exception; the CI gate remains effective.
- Full dependency/license/ownership and Git-history inventory is completed.
- Review all financial, remote side-effect, wallet, replication, self-modification, and credential paths; verify deny-by-default behavior with tests.
- Validate supported Windows and Ubuntu/Linux install/start/build/test paths in clean environments.
- Reconcile this audit document with actual current code and record reproducible commands/results.
- Obtain explicit review/approval before merging. Until then, Phase 0 is not passed and Phase 1 is not complete.


## 2026-12-17 — Phase 0 / Phase 1 verification

### Implemented on the development branch

- Local-only startup is the first-run default. Conway registration, provisioning, remote state, remote heartbeat work, and remote sandbox orchestration are skipped in local-only mode.
- Ollama with `qwen2.5:3b` is the default inference route. Unknown model IDs fail closed; paid providers are disabled by default and require explicit configuration plus per-run approval. OpenRouter free inference is an optional, quota-verified path that falls back only to Ollama.
- Automatic USDC top-ups and automatic credit purchases were removed from startup, sandbox retry, and heartbeat flows. Financial, transfer, x402, replication, and self-modification tool categories are blocked.
- A restricted local workspace provides list/read/write operations under `~/.automaton/workspace`, with traversal and symlink checks, size limits, and private file permissions. It does not expose unrestricted host shell access.
- Jobicy's public job feed is available as an owner-opt-in, read-only task connector with attribution, response bounds, URL validation, caching, request spacing, and bounded rate-limit retries.
- Provider and task-connector policies are separate. Paid/metered task connectors are not exposed by default.
- Windows path normalization and test fixtures were hardened. CI now includes a full-history Gitleaks scan, Node 20/22 Linux validation, Windows validation, frozen-lock checks, lint, build, tests, and high/critical dependency audit.
- README, security policy, provider/connector policy, and third-party license review were updated. Package metadata now identifies the DigiCoda repository while the upstream MIT license and attribution remain intact.

### Verified CI result

**Workflow run:** [CI #118](https://github.com/digicoda/automaton/actions/runs/49989042148)  
**Validated commit:** `7417cf93ef65e60bd9ae014f13b37bfbb0f0f435`

| Check | Result |
|---|---|
| Frozen pnpm install | Passed |
| TypeScript typecheck — Ubuntu Node 20 | Passed |
| TypeScript typecheck — Ubuntu Node 22 | Passed |
| ESLint security/correctness rules — Ubuntu Node 20/22 | Passed |
| Production build — Ubuntu Node 20/22 | Passed |
| Complete Vitest suite — Ubuntu Node 20/22 | Passed |
| Frozen install, typecheck, lint, build — Windows Node 22 | Passed |
| Complete Vitest suite — Windows Node 22 | Passed |
| Gitleaks full reachable Git history | Passed with one exact, documented allowlist for a historical public Hardhat test key; the current fixture was removed |
| npm audit | Zero reported vulnerabilities at all severities in the generated inventory |
| High/critical dependency audit gate | Passed |

The dependency inventory contains 278 packages. Three packages with missing SPDX metadata were checked against their upstream license files (MIT, MIT, and Unlicense). One transitive dependency, `rpc-websockets@9.3.5`, declares `LGPL-3.0-only`; it is documented in `docs/THIRD_PARTY_LICENSE_REVIEW.md` and requires distribution-specific legal review before a closed-source or bundled commercial release.

### Phase 0 gate decision

The engineering quality gate is **passed**: secret scan, dependency audit, license identification, documentation, typecheck, lint, build, complete tests, and Linux/Windows validation all passed on the recorded commit. This is not legal clearance for every possible commercial distribution format; the LGPL dependency obligations must be reviewed for the intended packaging method.

### Phase 1 scope boundary / later work

The Phase 1 local-first core work is implemented and validated. The following are not part of Phase 0/1 and remain in their later roadmap phases: Windows/Ubuntu automatic installers, Tauri desktop app, React local web dashboard, per-action approval UI, full isolated code-execution sandbox, and broader business/client/social connectors. Until per-action approval UI exists, keep remote side-effect mode disabled. Local-only setup still creates a local wallet identity file for inherited interface compatibility; it is not registered or used for transactions.

The development PR remains Draft and unmerged. `main` and `digicoda/ai-social-agent` were not modified.
