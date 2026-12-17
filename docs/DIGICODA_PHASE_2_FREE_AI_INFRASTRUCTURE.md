# Phase 2 — Free AI Infrastructure

**Status:** Implementation started on `phase-1/core-audit`. Phase 2 is not yet complete.

## Locked requirements

- $0 default; no paid inference or automatic paid fallback.
- Free hosted providers are disabled until the owner supplies a key, explicitly opts in, and confirms the account is on a genuinely free plan.
- Ollama remains the local fallback and default.
- Quotas must be tracked conservatively. Unknown quota is never treated as unlimited/free.
- Provider outages, 429s, timeouts, missing credentials, and exhausted quota fall back to Ollama only.
- Provider credentials are environment-only and must never be written to config, logs, or Git.
- Do not send confidential source code, secrets, customer data, or personal information to hosted free providers.
- Inference providers and task connectors remain separate systems.

## Implemented in this Phase 2 work-in-progress

### 1. Central free-provider registry

`src/inference/free-provider-registry.ts` defines explicit provider manifests with:
- stable ID, endpoint, API-key environment variable and opt-in variables;
- default model;
- pricing/plan assumptions and local quota ceilings;
- data retention/training policy notes;
- disabled-by-default and no-paid-fallback guarantees.

The runtime now uses this registry to decide which optional free providers are enabled.

### 2. Groq Free Plan adapter

- OpenAI-compatible endpoint: `https://api.groq.com/openai/v1`.
- Default model: `openai/gpt-oss-20b`.
- Opt-in requires all three values:
  - `GROQ_API_KEY`
  - `AUTOMATON_ENABLE_GROQ_FREE=1`
  - `AUTOMATON_CONFIRM_GROQ_FREE_PLAN=1`
  - `AUTOMATON_ALLOW_GROQ_NON_SENSITIVE_PROMPTS=1`
- The confirmation variable is an owner attestation that the Groq organization is on its no-charge Free plan.
- A separate prompt-consent variable is required before non-sensitive prompts can leave the machine. The same API endpoint/key family can be used on paid plans; Automaton cannot independently verify account billing status. Do not enable this flag on a paid Developer or other billable plan.
- A persistent SQLite safety ledger enforces Automaton-local ceilings of **50 requests/day and 8 requests/minute**. These are deliberately conservative Automaton guardrails, not Groq's guaranteed plan quotas. Groq quotas are organization/model-specific and may change; read current limits in the Groq console and response headers.
- A request is reserved before sending. A failed request still consumes the local reservation. No automatic retries are made against Groq for free-plan calls.
- Missing key/opt-in, quota exhaustion, 429, network errors, or provider errors proceed to the next enabled free route or local Ollama. There is no paid fallback.

Groq documents its OpenAI-compatible base URL at https://console.groq.com/docs/openai and rate-limit behavior at https://console.groq.com/docs/rate-limits. Groq states inference inputs/outputs are not retained by default, but reliability/abuse monitoring may retain them for up to 30 days; eligible accounts can enable Zero Data Retention: https://console.groq.com/docs/your-data. Do not submit sensitive data.

### 3. OpenRouter remains optional

- Existing free-only `openrouter/free` route remains opt-in.
- Authoritative account daily free quota is read from OpenRouter key metadata.
- The local SQLite ledger and rolling-minute ceiling remain in force.
- Only the free router is requested; paid model names are not used.
- The selected upstream model provider may have different data-handling terms. Treat OpenRouter prompts as non-sensitive.

Official OpenRouter free-model limits and routing: https://openrouter.ai/collections/free-models and https://openrouter.ai/pricing.

### 4. Persistent quota ledger

`src/inference/free-provider-quota.ts` adds a provider-scoped SQLite ledger:
- atomic reservation before network use;
- UTC daily window and rolling 60-second request window;
- owner-only database directory/file permissions where supported;
- local guardrails persist across restarts;
- invalid provider IDs and invalid limits are rejected.

## Local setup for Groq (optional)

PowerShell:
```powershell
$env:GROQ_API_KEY = "your-groq-api-key"
$env:AUTOMATON_ENABLE_GROQ_FREE = "1"
$env:AUTOMATON_CONFIRM_GROQ_FREE_PLAN = "1"
```

Ubuntu/Linux:
```bash
export GROQ_API_KEY="your-groq-api-key"
export AUTOMATON_ENABLE_GROQ_FREE=1
export AUTOMATON_CONFIRM_GROQ_FREE_PLAN=1
export AUTOMATON_ALLOW_GROQ_NON_SENSITIVE_PROMPTS=1
```

Only set the confirmation variable if the Groq account is confirmed to be on its no-charge Free plan. The runtime uses only the registry-approved default Groq model; it does not accept an arbitrary model override from the environment. Keep the API key out of `automaton.json`, shell history where possible, screenshots, and Git. Restart Automaton after setting the variables.

The Groq API key is not needed to use Automaton. With no opt-in, the runtime stays on local Ollama (or another separately opted-in free route).

## Tests added

- Provider registry remains disabled by default.
- Groq requires key + explicit opt-in + free-plan confirmation.
- Persistent quota ledger tests daily and rolling-minute limits and restart persistence.
- Inference tests cover Groq free routing, 429 fallback to Ollama, and no implicit environment-key use.

CI must pass typecheck, lint, build, full tests on Ubuntu Node 20/22 and Windows Node 22 before this work is considered validated.

## Not yet complete

- A live Groq API test with the owner's free-plan key (must be run by the owner; no key is available in the repository).
- Provider status/remaining quota surfaced in the local dashboard (dashboard is a later phase).
- Task-aware routing across Groq/OpenRouter/Ollama with provider-specific capability scoring.
- Additional providers such as Gemini and Cloudflare Workers AI. Gemini's free-tier data-use terms require special privacy treatment; Cloudflare's Neuron-based quota needs its own cost estimator and hard stop. They are not enabled by this implementation.
- Ollama model performance profiles, memory-aware model recommendations, and setup diagnostics for low-RAM Windows/Linux systems.
- Provider-specific circuit-breaker/backoff metrics and operational diagnostics.

## Safety invariants

1. No paid endpoint is selected as a fallback.
2. Hosted free inference is never enabled by default.
3. No API key is read implicitly by the inference client; the caller passes it only after opt-in checks.
4. Every Groq request is locally reserved before dispatch.
5. A provider failure falls through to Ollama; caller cancellation is propagated and does not trigger a second request.
6. Secrets and customer/private content are not written to the provider quota database or logs.
