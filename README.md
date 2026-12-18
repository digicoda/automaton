# DigiCoda Automaton

A local-first AI agent runtime based on the upstream [Conway Automaton](https://github.com/Conway-Research/automaton) project. This repository preserves the upstream MIT license and notices while adding DigiCoda's local runtime, provider, connector, and safety work.

> **Engineering status:** Phase 0 technical quality gate and Phase 1 core validation passed in CI on commit `7417cf93ef65e60bd9ae014f13b37bfbb0f0f435`. This is not yet a production installer or a commercially cleared distribution.

## Safety defaults

- **Local-only by default.** First-run setup does not contact Conway or require a Conway API key.
- **Local inference by default.** Ollama with `qwen2.5:3b` is the default model.
- **No paid inference fallback.** Paid providers are disabled unless separately configured and approved.
- **No automatic funding or purchases.** Automatic USDC top-ups were removed; financial, transfer, x402, replication, and self-modification tool categories are blocked.
- **Restricted workspace.** Local file tools are limited to `~/.automaton/workspace`; there is no unrestricted host shell or host-wide filesystem tool in local-only mode.
- **Remote connectors are opt-in.** Jobicy job search is read-only and disabled until explicitly enabled. OpenRouter free inference is also opt-in, quota-checked, and falls back only to local Ollama.
- **No automatic applications or publishing.** The runtime does not automatically apply for jobs, contact clients, send email, or publish social posts.

A local wallet identity file is still created for compatibility with inherited identity interfaces. In local-only mode it is not registered, funded, or used for transactions. Keep the file private and never fund this local-only identity.

Remote side effects require both `AUTOMATON_APPROVE_REMOTE_ACTIONS=1` and an exact comma-separated tool-name allowlist in `AUTOMATON_APPROVED_REMOTE_TOOLS`. This is an interim environment gate, not an interactive approval UI. Keep remote mode disabled until the dedicated per-action approval interface is implemented and tested.

## Requirements

- Node.js 20 or 22
- pnpm 10.28.1
- Git
- [Ollama](https://ollama.com/) running locally

## Quick start

Install the default local model:

```bash
ollama pull qwen2.5:3b
```

Clone and build:

```bash
git clone https://github.com/digicoda/automaton.git
cd automaton
pnpm install --frozen-lockfile
pnpm build
node dist/index.js --run
```

The first-run wizard defaults to local-only mode. No paid API key, Conway API key, wallet funding, or remote sandbox is required.

## Optional free services

### Groq Free Plan inference

Groq is disabled by default. It is only attempted when you supply a Groq API key, explicitly opt in, and attest that the account is on Groq's no-charge Free plan. Automaton cannot independently verify the account's billing tier; never enable this on a billable plan.

PowerShell:
```powershell
$env:GROQ_API_KEY = "your-key"
$env:AUTOMATON_ENABLE_GROQ_FREE = "1"
$env:AUTOMATON_CONFIRM_GROQ_FREE_PLAN = "1"
$env:AUTOMATON_ALLOW_GROQ_NON_SENSITIVE_PROMPTS = "1"
```

Ubuntu / Linux:
```bash
export GROQ_API_KEY="your-key"
export AUTOMATON_ENABLE_GROQ_FREE=1
export AUTOMATON_CONFIRM_GROQ_FREE_PLAN=1
export AUTOMATON_ALLOW_GROQ_NON_SENSITIVE_PROMPTS=1
```

A separate explicit consent flag is required before any non-sensitive prompt is sent to Groq. A persistent local SQLite guard limits this route to 50 requests/day and 8/minute. These are Automaton safety ceilings, not Groq's guaranteed quotas. Failed attempts consume a reservation. Groq Free inference is attempted before OpenRouter Free and Ollama; any failure falls back only to another explicitly enabled free route or local Ollama. Do not send confidential code, secrets, customer data, or personal information to hosted free providers. See [Phase 2 Free AI Infrastructure](docs/DIGICODA_PHASE_2_FREE_AI_INFRASTRUCTURE.md).

### Jobicy read-only job search

The public Jobicy connector is disabled by default. Enable it only when needed.

PowerShell:

```powershell
$env:AUTOMATON_ENABLE_JOBICY = "1"
node dist/index.js --run
```

Ubuntu / Linux:

```bash
export AUTOMATON_ENABLE_JOBICY=1
node dist/index.js --run
```

It uses Jobicy's public read-only feed, retains source attribution and original listing URLs, and does not submit applications or personal data.

### OpenRouter free inference

OpenRouter free inference is disabled by default. It requires both an API key and explicit opt-in:

```bash
export OPENROUTER_API_KEY="..."
export AUTOMATON_ENABLE_OPENROUTER_FREE=1
```

The runtime verifies account quota, records reservations locally, enforces daily and per-minute limits, and falls back to Ollama only. Do not send confidential code, customer information, credentials, or other sensitive data to a third-party inference provider.

## Validation commands

```bash
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run lint
pnpm run build
pnpm test
pnpm audit --audit-level=high
pnpm licenses list --recursive --json
```

CI validates Node.js 20 and 22 on Ubuntu and Node.js 22 on Windows. It also runs a full-history Gitleaks scan, a high/critical dependency audit, typecheck, build, and the complete test suite.

## Current scope and limitations

The current work is focused on the local-first runtime and Phase 0 / Phase 1 core audit. The following roadmap deliverables are not part of this phase and are not claimed as complete:

- Windows and Ubuntu automatic installers
- Tauri desktop application
- React local web dashboard
- Per-action approval UI for remote side effects
- Full isolated code-execution sandbox
- Broader business research, client acquisition, and social publishing connectors

See [the Phase 1 core audit](docs/DIGICODA_PHASE_1_CORE_AUDIT.md), [Phase 2 Free AI Infrastructure](docs/DIGICODA_PHASE_2_FREE_AI_INFRASTRUCTURE.md), [Phase 3 Business Research Engine plan](docs/DIGICODA_PHASE_3_BUSINESS_RESEARCH_ENGINE.md), [provider and connector policy](docs/PROVIDER_AND_CONNECTOR_POLICY.md), [security policy](SECURITY.md), and [third-party license review](docs/THIRD_PARTY_LICENSE_REVIEW.md).

## Upstream attribution and license

DigiCoda Automaton is derived from [Conway-Research/automaton](https://github.com/Conway-Research/automaton). Upstream MIT copyright and license notices are retained. DigiCoda's modifications do not imply exclusive ownership of inherited upstream code.

MIT License. See [LICENSE](LICENSE).
