import { getOllamaRuntimeProfile, type OllamaRuntimeProfile } from "./ollama-runtime-profile.js";
export interface OllamaTag {
  name?: string;
  model?: string;
}

export interface OllamaTagsResponse {
  models?: OllamaTag[];
}

export interface OllamaHealthResult {
  baseUrl: string;
  model: string;
  availableModels: string[];
  runtimeProfile: OllamaRuntimeProfile;
}

/** Enforce a truly local Ollama endpoint for the local-only runtime. */
export function assertLocalOllamaUrl(baseUrl: string): void {
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error(`Invalid Ollama URL: ${baseUrl}`);
  }
  const host = parsed.hostname.toLowerCase();
  const loopback = host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
  if (!loopback || !["http:", "https:"].includes(parsed.protocol)) {
    throw new Error(
      "Local-only mode requires Ollama on this computer (localhost, 127.0.0.1, or ::1). Remote Ollama URLs are blocked to prevent prompts leaving the machine.",
    );
  }
}

/**
 * Check the local Ollama daemon and configured model before starting the agent.
 * This avoids a long-running runtime that silently fails on its first turn.
 */
export async function checkOllamaModel(
  baseUrl: string,
  modelId: string,
  timeoutMs = 5_000,
  fetcher: typeof fetch = fetch,
): Promise<OllamaHealthResult> {
  assertLocalOllamaUrl(baseUrl);
  const normalizedBase = baseUrl.replace(/\/$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(`${normalizedBase}/api/tags`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Ollama health check failed with HTTP ${response.status}.`);
    }
    const payload = await response.json() as OllamaTagsResponse;
    const availableModels = (Array.isArray(payload.models) ? payload.models : [])
      .map((entry) => entry.name || entry.model || "")
      .filter(Boolean);
    const normalizedRequested = modelId.trim();
    if (!availableModels.some((name) => name === normalizedRequested)) {
      throw new Error(
        `Ollama is running, but model "${normalizedRequested}" is not installed. Run: ollama pull ${normalizedRequested}`,
      );
    }
    return { baseUrl: normalizedBase, model: normalizedRequested, availableModels, runtimeProfile: getOllamaRuntimeProfile() };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`Ollama did not respond within ${timeoutMs}ms at ${normalizedBase}. Start Ollama and retry.`);
    }
    if (error instanceof TypeError) {
      throw new Error(`Cannot connect to Ollama at ${normalizedBase}. Start the Ollama service and retry.`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
