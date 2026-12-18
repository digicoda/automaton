# DigiCoda provider and task-connector policy

## Runtime selection order

1. **Free API / verified free credits** — only when configured by the owner, the task is supported, and remaining quota is known to be greater than zero.
2. **Ollama local** — the default no-provider-cost inference fallback.
3. **Paid API** — only when the owner enabled that provider, explicitly approved the current run, and the estimated cost is within a configured remaining budget.
4. If no eligible provider exists, report that the task cannot currently run. Never silently switch to paid service.

A provider outage, timeout, rate limit, unknown quota, or missing key must never be interpreted as permission to spend money.

## Separate AI inference from task APIs

Inference providers generate or reason over text/code. Task connectors perform specific work and may have independent quotas and terms.

| Workload | Connector categories to evaluate |
|---|---|
| Job search | Job-board/search APIs, public career pages, RSS feeds |
| Client hunting | Search APIs, business directories with permitted access, company websites |
| Research | Search/news APIs, public datasets, RSS |
| Content writing | Inference provider plus optional grammar/SEO APIs |
| Coding/development | Inference provider, Git hosting APIs, package registries, documentation search |

A search API is not an LLM provider. Its connector must independently declare its pricing/quota, allowed use, data retention, rate limits, and whether commercial use is permitted.

## Provider registration requirements

Every connector/provider must declare:
- stable provider ID and supported workloads;
- API base URL and authentication method (secrets stored locally, never committed);
- pricing type: free, free-credit, or paid;
- quota source and last verification time;
- rate limits, data retention, training/data-use terms, and commercial-use terms;
- timeout/retry limits and a disable switch;
- whether it can return untrusted content (default yes; sanitize before agent use).

Unknown quota is **not** free quota. Free credits expiring or changing terms must be rechecked by the owner. No provider may initiate purchases, auto-top-ups, or paid plan upgrades.

## Initial provider families to evaluate (not yet enabled)

- Free/open-model inference endpoints with explicit free quotas.
- Ollama local inference.
- Owner-configured paid inference endpoints, including Conway-compatible endpoints if retained.
- Search/job/business data connectors with free tiers or public access, only where their terms permit the intended use.

This is a policy and architecture baseline, not a claim that any named service currently offers a permanent free tier. Verify current official pricing and terms before shipping an integration.


## Implemented local-first runtime defaults

- New installations default to the local Ollama model `qwen2.5:3b` at `http://localhost:11434`.
- Remote inference providers are disabled by default. They are treated as paid until a provider-specific verified-free quota and terms adapter exists.
- Remote providers require both the persisted owner setting `allowPaidInference: true` and the one-run environment approval `AUTOMATON_APPROVE_PAID_INFERENCE=1`.
- Unknown models/providers must fail closed; they must not fall back to Conway.
- Provider outages do not authorize switching to a paid provider.
- Free task connectors (job search, client discovery, web research, code hosting, etc.) are separate from LLM inference and must each be verified for quota, data handling, retention, and commercial use before activation.
- Automatic credit purchases/top-ups are disabled. Any purchase must be a separately approved user action.


## Remote action approval

Remote side-effect tool categories are disabled by default even when Conway credentials exist. They require `localOnly: false` and `AUTOMATON_APPROVE_REMOTE_ACTIONS=1` for the current process. Financial transfers, purchases, x402 payments, replication, self-modification and skill installation/removal remain blocked pending a dedicated per-action approval flow.


## Restricted local workspace

Local-only mode exposes a small workspace toolset rooted at `workspaceDir` (default `~/.automaton/workspace`). It supports list/read/write only, rejects absolute paths, traversal and symlinks, and limits each file to 1 MiB. It does not grant shell access or access to arbitrary host paths. This is the safe local file-operation foundation; a separately isolated execution environment is still required before enabling code execution.

## OpenRouter Free Inference (implemented)

- The live inference client attempts OpenRouter's `openrouter/free` route before the selected local Ollama model when `OPENROUTER_API_KEY` is configured.
- `openrouter/free` is the provider's free-only model router; this implementation does not request named paid models and never retries a paid endpoint.
- A local SQLite quota ledger is stored at `~/.automaton/provider-quota.sqlite`. Reservations are committed before inference because OpenRouter counts failed free-model attempts toward the daily allowance.
- The ledger enforces the account-reported UTC daily free-model quota (conservatively defaults to 50 when account metadata cannot be read) and 20 requests per minute. The authoritative daily usage/limit is refreshed from `GET /api/v1/key` at most once every 30 seconds.
- When the key is absent, quota is exhausted, the account metadata endpoint is unavailable, or the free route fails, inference continues with the configured local Ollama model. It does not switch to a paid provider.
- Configure the key as the `OPENROUTER_API_KEY` environment variable and explicitly opt in with `AUTOMATON_ENABLE_OPENROUTER_FREE=1` on Windows or Ubuntu. Both are required before prompts can leave the local machine. Do not commit the key into Git or share it in logs.
- The key metadata request is used only to read free-model quota. No credit purchase, auto top-up, or paid inference is initiated.

- OpenRouter's Free plan does not provide data-policy-based routing, and `openrouter/free` can select among changing third-party free models. Do not send passwords, API secrets, customer personal data, or confidential source code through this route. Use Ollama for sensitive workloads until a provider-specific privacy policy is explicitly verified.

- Automated quota and persistence tests are included in `src/inference/openrouter-quota.test.ts`; runtime CI/build verification is still required before this feature is considered production-validated.

### Local environment setup

Windows PowerShell (current terminal):
```powershell
$env:OPENROUTER_API_KEY = "your-key"
$env:AUTOMATON_ENABLE_OPENROUTER_FREE = "1"
```

Ubuntu/Linux (current terminal):
```bash
export OPENROUTER_API_KEY="your-key"
export AUTOMATON_ENABLE_OPENROUTER_FREE=1
```

Restart Automaton after setting both variables. The key is read from the process environment and is not written into `automaton.json` or Git. If either variable is absent, Automaton uses Ollama directly.


## Jobicy public job-search connector (implemented, owner opt-in)

- `job_search` is available to the local-only agent as a read-only task connector under the `research` tool category.
- The public endpoint is `https://jobicy.com/api/jobs`; no API key is required. The integration never sends an Authorization header and never uses the optional Commercial Jobs API, which can charge USD 0.01 for newly returned direct application links.
- Enable explicitly with `AUTOMATON_ENABLE_JOBICY=1`. No connector request is made before opt-in.
- Supports keyword, location, industry, seniority, employment type, result count (maximum 25), cursor pagination, and single-job lookup by ID.
- Applies a 15-second timeout, 1.5 MB response limit, 5-minute in-memory cache, 1-second minimum request interval, strict input validation, and source URL host validation.
- Job description HTML is converted to plain text and truncated before returning to the model. Job listings remain untrusted external content; the tool does not apply to jobs, send messages, or submit personal data.
- Jobicy's public-feed fair-use rules require source attribution and retention of the Jobicy listing URL. The connector returns both with each result. Refresh/caching behavior must remain respectful of provider limits.
- Windows PowerShell: `$env:AUTOMATON_ENABLE_JOBICY = "1"`
- Ubuntu/Linux: `export AUTOMATON_ENABLE_JOBICY=1`
- The connector is free/public, but it is not a general web-search provider and does not yet cover Pakistan-only local vacancies. Additional task connectors must be registered separately with their own terms and quota checks.


## Task connector registry and current owner policy

- Task/data connectors have their own manifest and pricing policy, separate from LLM inference providers.
- Each connector declares workload, pricing class, authentication requirement, owner opt-in environment variable, read-only status, paid-fallback policy, attribution requirement, and commercial-use permission.
- The registry currently exposes only Jobicy's free public read-only jobs API, and only after `AUTOMATON_ENABLE_JOBICY=1`.
- `free_tier`, `metered`, and `paid` connectors remain blocked until a provider-specific quota ledger and explicit per-action approval mechanism exist. No paid fallback is permitted.
- Connector discovery returns metadata for a future dashboard/settings UI; disabled connectors are not exposed to the agent.
- Jobicy requests are serialized per process, spaced by at least one second, cached for five minutes, and retry HTTP 429 only when the provider's Retry-After delay is within the bounded retry window. Request timeout includes reading the response body.
- Jobicy's public API currently accepts 1–100 results; Automaton deliberately caps each response at 25 to keep local inference and context usage lightweight. It supports tag, geo, industry, level, type, employer, order, cursor, and jobId filters. A jobId lookup cannot be combined with feed filters.
- The public API returns Jobicy listing URLs only. The optional commercial API can charge USD 0.01 for some original ATS links and is never used.
- Jobicy's feed covers recent remote vacancies (seven-day publication window); absence from the feed does not prove a saved vacancy is closed. The API has a batch status endpoint for later availability checks, but scheduled status synchronization is not enabled yet.


## Phase 2 — Free AI inference providers (implementation in progress)

- A central manifest registry now lists Groq Free Plan and OpenRouter Free Models. Hosted providers remain disabled by default.
- Groq requires `GROQ_API_KEY`, `AUTOMATON_ENABLE_GROQ_FREE=1`, and `AUTOMATON_CONFIRM_GROQ_FREE_PLAN=1`, and `AUTOMATON_ALLOW_GROQ_NON_SENSITIVE_PROMPTS=1`. The confirmation value is an owner attestation that the Groq organization is on its no-charge Free plan; Automaton cannot independently inspect the account billing tier. Never enable it for a billable account.
- Groq uses the documented OpenAI-compatible API at `https://api.groq.com/openai/v1`, default model `openai/gpt-oss-20b`, and a persistent local safety ceiling of 50 requests/day and 8/minute. These are Automaton guardrails, not vendor-published guaranteed quotas.
- Groq reservations are committed before requests; free-provider failures and 429s fall through to OpenRouter Free if separately enabled, then Ollama. No paid fallback is available.
- Groq says inference inputs/outputs are not retained by default; reliability/abuse monitoring may retain them up to 30 days, with eligible Zero Data Retention controls. Do not send sensitive data.
- The generic provider-scoped quota ledger persists local daily and rolling-minute reservations in SQLite.
- Full implementation details, setup, test coverage and remaining work are tracked in [Phase 2 Free AI Infrastructure](DIGICODA_PHASE_2_FREE_AI_INFRASTRUCTURE.md).
