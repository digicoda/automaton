#!/usr/bin/env node
/**
 * Owner-side live acceptance checks for the DigiCoda Automaton Phase 2 stack.
 *
 * This script makes real requests only to the local Ollama daemon and, when
 * explicitly opted in, the Groq Free Plan API. It never prints credentials,
 * prompt contents, or raw provider error bodies.
 *
 * Run after: pnpm build
 * Then:      pnpm run test:live
 */
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createInferenceClient } from "../dist/conway/inference.js";

const MODEL = "qwen2.5:3b";
const OLLAMA_BASE_URL = (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434")
  .replace(/\/$/, "");
const GROQ_REQUIRED_ENV = [
  "GROQ_API_KEY",
  "AUTOMATON_ENABLE_GROQ_FREE",
  "AUTOMATON_CONFIRM_GROQ_FREE_PLAN",
  "AUTOMATON_ALLOW_GROQ_NON_SENSITIVE_PROMPTS",
];

let failed = false;
const report = (name, ok, detail) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${detail}`);
  if (!ok) failed = true;
};

async function main() {
  console.log("DigiCoda Automaton — Phase 2 Live Acceptance");
  console.log(`Ollama endpoint: ${OLLAMA_BASE_URL}`);
  console.log(`Local model: ${MODEL}`);

  // Check that the configured endpoint is genuinely local before sending data.
  let parsed;
  try {
    parsed = new URL(OLLAMA_BASE_URL);
  } catch {
    report("Ollama endpoint", false, "OLLAMA_BASE_URL is not a valid URL.");
    return finish();
  }
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname.toLowerCase()) ||
      !["http:", "https:"].includes(parsed.protocol)) {
    report("Ollama endpoint", false, "Only a loopback Ollama endpoint is allowed.");
    return finish();
  }

  let tags;
  try {
    const response = await fetch(`${OLLAMA_BASE_URL}/api/tags`, {
      signal: AbortSignal.timeout(7000),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    tags = await response.json();
    const names = Array.isArray(tags.models)
      ? tags.models.map((entry) => entry.name || entry.model || "")
      : [];
    report("Ollama daemon and model", names.includes(MODEL),
      names.includes(MODEL) ? `${MODEL} is installed and the daemon responds.`
        : `${MODEL} is missing; run: ollama pull ${MODEL}`);
    if (!names.includes(MODEL)) return finish();
  } catch (error) {
    report("Ollama daemon", false,
      error?.name === "TimeoutError" ? "No response within 7 seconds." : "Cannot reach the local Ollama API.");
    return finish();
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "digicoda-acceptance-"));
  const quotaDb = path.join(tempDir, "provider-quota.sqlite");
  let client;
  try {
    client = createInferenceClient({
      apiUrl: "https://api.conway.tech",
      apiKey: "",
      defaultModel: MODEL,
      maxTokens: 96,
      lowComputeModel: MODEL,
      ollamaBaseUrl: OLLAMA_BASE_URL,
      groqApiKey: process.env.GROQ_API_KEY,
      groqFreeEnabled: process.env.AUTOMATON_ENABLE_GROQ_FREE === "1" &&
        process.env.AUTOMATON_CONFIRM_GROQ_FREE_PLAN === "1" &&
        process.env.AUTOMATON_ALLOW_GROQ_NON_SENSITIVE_PROMPTS === "1" &&
        Boolean(process.env.GROQ_API_KEY?.trim()),
      groqFreeModel: "openai/gpt-oss-20b",
      groqQuotaDbPath: quotaDb,
      getModelProvider: (modelId) => modelId === MODEL ? "ollama" : undefined,
      allowPaidProviders: false,
    });

    // General workload is deliberately local-only, even when Groq is enabled.
    try {
      const local = await client.chat(
        [{ role: "user", content: "Reply with exactly: OLLAMA_LIVE_OK" }],
        { workload: "general", maxTokens: 32, signal: AbortSignal.timeout(65000) },
      );
      const localOk = local.model === MODEL && local.message.content.trim().length > 0;
      report("Automaton → Ollama native inference", localOk,
        localOk ? `received a response from ${local.model}.`
          : `expected ${MODEL}; received a different model or empty response.`);
    } catch {
      report("Automaton → Ollama native inference", false,
        "The real Automaton inference client could not complete a local request.");
    }

    const missing = GROQ_REQUIRED_ENV.filter((name) => {
      if (name === "GROQ_API_KEY") return !process.env[name]?.trim();
      return process.env[name] !== "1";
    });
    if (missing.length) {
      report("Groq Free Plan live request", false,
        `not run; configure these local environment variables: ${missing.join(", ")}.`);
      return finish();
    }

    // This prompt contains no private data. The explicit workload is the only
    // route eligible for hosted free inference.
    try {
      const remote = await client.chat(
        [{ role: "user", content: "Reply with exactly: GROQ_LIVE_OK" }],
        { workload: "research", maxTokens: 48, signal: AbortSignal.timeout(65000) },
      );
      const diagnostics = client.getDiagnostics?.();
      const groqQuota = diagnostics?.quotas?.find((entry) => entry.providerId === "groq");
      const usedGroq = remote.model === "openai/gpt-oss-20b";
      report("Groq Free Plan live request", usedGroq,
        usedGroq ? "received a response from the registry-pinned Groq model."
          : "Groq did not complete; the inference client returned its local fallback instead.");
      report("Groq local quota reservation", Boolean(groqQuota && groqQuota.dailyUsed > 0),
        groqQuota ? `${groqQuota.dailyUsed}/${groqQuota.dailyLimit} local daily safety reservations used.`
          : "Groq quota diagnostics were not available.");
    } catch {
      report("Groq Free Plan live request", false,
        "The request failed; detailed provider output was suppressed to protect account data.");
    }
  } finally {
    client?.close?.();
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
  }

  return finish();
}

function finish() {
  console.log("");
  if (failed) {
    console.log("RESULT: NOT ACCEPTED — resolve the failed checks and run again.");
    process.exitCode = 1;
  } else {
    console.log("RESULT: ALL LIVE CHECKS PASSED.");
  }
}

main().catch(() => {
  report("Acceptance runner", false, "Unexpected runner error; sensitive details were suppressed.");
  finish();
});
