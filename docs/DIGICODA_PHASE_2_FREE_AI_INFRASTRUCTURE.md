# Phase 2 — Free AI Infrastructure

**Status:** Implementation work is complete on `phase-1/core-audit`; final owner-side live verification is pending. The dedicated live acceptance runner is available as `pnpm run test:live`.

## Locked requirements

- $0 default; no paid inference or automatic paid fallback.
- Hosted providers are disabled until the owner supplies a key, explicitly opts in, and confirms the account is on a genuinely free plan.
- Ollama remains the default local route and the only automatic fallback.
- Unknown quota is never treated as unlimited/free.
- Provider outages, 429s, timeouts, missing credentials, and exhausted quota fall back to Ollama only.
- Credentials are environment-only; never write them to config, logs, Git, or quota databases.
- Do not send confidential source code, secrets, customer data, or personal information to hosted providers.
- Inference providers and task connectors are separate systems.

## Implemented

### Provider registry and routes

- `src/inference/free-provider-registry.ts` centralizes provider manifests, environment gates, free-only declarations, quota ceilings, and data-use notes.
- Groq Free Plan uses `https://api.groq.com/openai/v1` and the registry-pinned `openai/gpt-oss-20b` model.
- Groq requires `GROQ_API_KEY`, `AUTOMATON_ENABLE_GROQ_FREE=1`, `AUTOMATON_CONFIRM_GROQ_FREE_PLAN=1`, and `AUTOMATON_ALLOW_GROQ_NON_SENSITIVE_PROMPTS=1`.
- The confirmation flag is an owner attestation. Automaton cannot independently inspect the provider's billing tier. Never enable it for a billable account.
- Groq local safety ceilings are 50 requests/day and 8/minute. These are Automaton guardrails, not a promise of provider quota. Failed attempts consume reservations; no automatic Groq retries.
- OpenRouter uses only `openrouter/free`, explicit opt-in, account quota metadata, and a persistent local quota ledger.
- Provider credentials are passed by the runtime only after the opt-in gates; the inference client does not silently read environment keys.

### Persistent quota accounting

- `src/inference/free-provider-quota.ts` and `src/inference/openrouter-quota.ts` persist reservations in SQLite.
- Reservations are made before dispatch; daily and rolling-minute windows are enforced.
- SQLite files use owner-only POSIX permissions where supported. Windows relies on the user's profile ACL.
- Quota status can be read through the inference client's optional `getDiagnostics()` method. It exposes provider IDs and aggregate counts only, never keys or prompt content.

### Workload-aware provider selection

- `InferenceRequest` and `InferenceOptions` carry an explicit workload classification: `general`, `job_search`, `client_hunting`, `research`, `content_writing`, `coding`, or `development`.
- The inference router maps its built-in task types to conservative workload defaults; callers can override with a more precise classification.
- Hosted free providers require an exact capability match. A generic `general` declaration does not implicitly authorize coding/development.
- Groq and OpenRouter are eligible only for explicitly classified job-search, client-hunting, research, and content-writing tasks. Unclassified/general agent turns, coding, and development remain local-only.
- OpenRouter is not eligible until its authoritative account quota metadata has been successfully verified. Unknown quota fails closed to Ollama.
- If the selected hosted free provider fails, the next eligible free provider may be attempted once; after that, the request goes to local Ollama. Paid providers are never part of this fallback chain.

### Provider circuit breakers

- `src/inference/provider-circuit-breaker.ts` implements independent in-memory breakers for Groq and OpenRouter.
- Three consecutive remote inference failures open that provider's circuit for 30 seconds.
- After cooldown, only one half-open probe is allowed. A successful probe closes the circuit; a failed probe re-opens it.
- Caller cancellation does not count as a provider failure.
- An open/free-provider failure falls through to the next eligible free route and then local Ollama. The local Ollama route has no shared remote circuit.
- Circuit state is exposed through `getDiagnostics()`; state resets on process restart (quota reservations persist).

### Ollama low-memory runtime tuning

- `src/inference/ollama-runtime-profile.ts` computes conservative resource settings from detected system RAM and CPU count:
  - up to 8 GB: 2K context, batch 64, at most 4 CPU threads;
  - above 8 GB through 16 GB: 4K context, batch 128, at most 6 threads;
  - above 16 GB: 8K context, batch 256, at most 8 threads.
- Local generation uses Ollama's native `POST /api/chat` transport.
- The native request applies `num_ctx`, `num_batch`, `num_thread`, `num_predict`, and `keep_alive`; tool schemas and prior tool calls are translated to the native message format.
- Native responses are normalized back into Automaton's shared inference response, including tool calls and prompt/evaluation token counts.
- The configured model and endpoint are checked by the startup health gate; local-only mode restricts the endpoint to loopback.

## Live acceptance test — owner machine

A dedicated runner is now available in the repository:

```bash
pnpm run test:live
```

This command builds the project, then runs `scripts/live-acceptance.mjs` against the real local Ollama daemon and (when fully opted in) the real Groq API. It does not start the long-running agent loop, does not print API keys or raw provider errors, uses a temporary SQLite quota database, and removes that temporary database after the test.

### 1. Ollama-only preparation

Install and start Ollama from https://ollama.com/ and install the pinned local model:

```bash
ollama pull qwen2.5:3b
ollama list
```

The runner verifies the loopback endpoint, installed model, and a real Automaton inference request classified as `general` (which must stay local).

### 2. Optional Groq Free Plan preparation

First verify in https://console.groq.com/ that the account is on a genuinely no-charge Free Plan. Create an API key locally. Do not paste it into chat, commit it, or add it to the repository.

PowerShell (current terminal session only):

```powershell
$env:GROQ_API_KEY = "YOUR_API_KEY"
$env:AUTOMATON_ENABLE_GROQ_FREE = "1"
$env:AUTOMATON_CONFIRM_GROQ_FREE_PLAN = "1"
$env:AUTOMATON_ALLOW_GROQ_NON_SENSITIVE_PROMPTS = "1"
pnpm run test:live
```

Ubuntu/Linux (current terminal session only):

```bash
read -s -p "Groq API key: " GROQ_API_KEY; echo
export GROQ_API_KEY
export AUTOMATON_ENABLE_GROQ_FREE=1
export AUTOMATON_CONFIRM_GROQ_FREE_PLAN=1
export AUTOMATON_ALLOW_GROQ_NON_SENSITIVE_PROMPTS=1
pnpm run test:live
unset GROQ_API_KEY
```

The Groq check sends only the fixed non-sensitive test prompt under the `research` workload. It verifies that the response came from the pinned Groq model and that a local quota reservation was recorded. If Groq fails, the runner reports that separately and the inference client may return the local Ollama fallback; that is not counted as a successful Groq test. The owner attestation flags do not prove the provider billing tier — the owner must check the console first.

If Groq is not configured, the runner reports the missing environment gates and exits non-zero rather than pretending the two-provider acceptance passed. A successful run ends with `RESULT: ALL LIVE CHECKS PASSED.`

### Platform notes

The same runner supports Windows PowerShell and Ubuntu/Linux with Node.js 20+ and pnpm 10.28.1. Run it from the repository root on the machine where Ollama is running. First-time model download needs internet; local Ollama inference thereafter can run offline. A Groq check necessarily needs internet.

## Optional Groq setup

Only enable the confirmation flag after checking the provider console confirms the account is on the no-charge Free Plan. Keep keys out of shell history where possible. Restart Automaton after setting variables. No key is required for local Ollama use.

## Provider data handling

- Groq's documentation describes its OpenAI-compatible endpoint and organization/model-specific rate limits. Its data documentation describes default inference retention separately from reliability/abuse monitoring; eligible Zero Data Retention availability is account-dependent. Do not send sensitive prompts.
- OpenRouter routes to upstream model providers with varying data policies. Treat prompts as non-sensitive and check the selected provider's policy.
- Free task connectors (for example Jobicy) remain governed by the separate task-connector manifest and are not inference providers.

## Tests and validation

Added unit coverage for provider opt-in gates, persistent quota limits, Groq/OpenRouter routing and fallback, circuit closed/open/half-open transitions, cancellation handling, native Ollama transport, workload privacy boundaries, and memory-profile selection. The live acceptance runner is an owner-side integration test; CI cannot substitute for a real Groq account or a real Ollama daemon on the owner's computer.

Required CI gate: frozen pnpm install, typecheck, lint, production build, complete tests on Ubuntu Node 20/22 and Windows Node 22, dependency audit, and full-history secret scan.

## Additional free-provider review (2026-12-17)

- **Gemini API Free Tier: not approved for Automaton's default provider pool.** Google's current unpaid-service terms state that prompts and outputs may be used to improve Google products and may be reviewed by humans; sensitive, confidential, and personal data must not be submitted. This is materially less private than the local-first default. A future adapter would need a separate explicit non-sensitive-data consent gate and a strong account/billing-tier check; it is not enabled.
  - Pricing: https://ai.google.dev/gemini-api/docs/pricing
  - Additional terms: https://ai.google.dev/gemini-api/terms
- **Cloudflare Workers AI: candidate, not yet integrated.** Current documentation states the Free Workers plan includes 10,000 Neurons/day at no charge, while Workers Paid usage above that allowance is charged at $0.011 per 1,000 Neurons. Some models also require a paid plan. A safe adapter therefore needs model-specific neuron estimation, authoritative usage reconciliation, an owner attestation for Workers Free, and a hard stop before the free allocation; it must never be enabled on a billable plan.
  - Pricing: https://developers.cloudflare.com/workers-ai/platform/pricing/
  - Workers plan limits: https://developers.cloudflare.com/workers/platform/limits/
- Do not interpret an advertised daily free allocation as unlimited or as proof that a particular owner account cannot incur charges.

## Remaining / owner-side checks

- Run `pnpm run test:live` on the owner's Windows and/or Ubuntu machine with the local Ollama daemon running and `qwen2.5:3b` installed.
- Run the Groq part only after verifying the account's no-charge Free Plan and supplying the four opt-in environment values in that local terminal.
- Verify actual provider limits in the owner's Groq/OpenRouter consoles before enabling them. Local ceilings are defensive limits, not provider guarantees.
- Dashboard presentation of provider quota/circuit status belongs to Phase 6; the safe diagnostics API is now available to the future UI.
- Task-aware workload routing is implemented with exact capability matching and conservative local-only defaults for unclassified, coding, and development prompts.
- Additional providers (Gemini, Cloudflare Workers AI, etc.) remain disabled/not integrated until current free-plan quotas, billing behavior, terms, and data policies are independently verified.

## Safety invariants

1. No paid endpoint is selected as a fallback.
2. Hosted free inference is disabled by default.
3. Provider keys are passed only after explicit opt-in and are not persisted.
4. Every hosted free request is reserved locally before dispatch.
5. Caller cancellation propagates and does not trigger a fallback request.
6. Remote-provider failure cannot disable local Ollama.
7. No sensitive prompt data is sent to hosted free providers by default.
