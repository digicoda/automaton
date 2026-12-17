/**
 * Conway Inference Client
 *
 * Wraps Conway's /v1/chat/completions endpoint (OpenAI-compatible).
 * The automaton pays for its own thinking through Conway credits.
 */

import type {
  InferenceClient,
  ChatMessage,
  InferenceOptions,
  InferenceResponse,
  InferenceToolCall,
  TokenUsage,
  InferenceToolDefinition,
} from "../types.js";
import { ResilientHttpClient } from "./http-client.js";
import { OpenRouterQuotaManager } from "../inference/openrouter-quota.js";
import { selectProvider } from "../inference/provider-routing.js";
import { FreeProviderQuotaManager } from "../inference/free-provider-quota.js";
import { ProviderCircuitBreaker } from "../inference/provider-circuit-breaker.js";
import { getOllamaRuntimeProfile } from "../inference/ollama-runtime-profile.js";

const INFERENCE_TIMEOUT_MS = 60_000;

interface InferenceClientOptions {
  apiUrl: string;
  apiKey: string;
  defaultModel: string;
  maxTokens: number;
  lowComputeModel?: string;
  openaiApiKey?: string;
  anthropicApiKey?: string;
  ollamaBaseUrl?: string;
  openrouterApiKey?: string;
  openrouterQuotaDbPath?: string;
  /** Explicitly opted-in Groq Free Plan credentials and local quota ledger. */
  groqApiKey?: string;
  groqFreeEnabled?: boolean;
  groqFreeModel?: string;
  groqQuotaDbPath?: string;
  /** Optional registry lookup — if provided, used before name heuristics */
  getModelProvider?: (modelId: string) => string | undefined;
  /** Paid providers are denied unless both owner config and per-run approval allow them. */
  allowPaidProviders?: boolean;
}

type InferenceBackend = "conway" | "openai" | "anthropic" | "ollama" | "openrouter" | "groq";

function isLoopbackHttpUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return parsed.protocol.toLowerCase() === "http:" &&
      (host === "localhost" || host === "127.0.0.1" || host === "::1");
  } catch {
    return false;
  }
}

export function createInferenceClient(
  options: InferenceClientOptions,
): InferenceClient {
  const { apiUrl, apiKey, openaiApiKey, anthropicApiKey, ollamaBaseUrl, getModelProvider } = options;
  // The caller must enforce the explicit external-data opt-in before
  // passing a key. Do not silently read process.env here: that would bypass
  // the runtime's owner-controlled opt-in switch.
  const openrouterApiKey = options.openrouterApiKey;
  const quotaManager = openrouterApiKey && options.openrouterQuotaDbPath
    ? new OpenRouterQuotaManager(options.openrouterQuotaDbPath)
    : undefined;
  const groqApiKey = options.groqFreeEnabled === true ? options.groqApiKey : undefined;
  const groqFreeModel = options.groqFreeModel || "openai/gpt-oss-20b";
  const groqQuotaManager = groqApiKey && options.groqQuotaDbPath
    ? new FreeProviderQuotaManager(options.groqQuotaDbPath, "groq", 50, 8)
    : undefined;
  let lastQuotaRefreshAt = 0;
  let hasRemoteQuotaSnapshot = false;
  const refreshOpenRouterQuota = async (signal?: AbortSignal): Promise<void> => {
    if (!quotaManager || !openrouterApiKey) throw new Error("OpenRouter quota manager is unavailable.");
    if (hasRemoteQuotaSnapshot && Date.now() - lastQuotaRefreshAt < 30_000) return;
    const response = await openRouterHttpClient.request("https://openrouter.ai/api/v1/key", {
      method: "GET",
      headers: { Authorization: `Bearer ${openrouterApiKey}` },
      timeout: 10_000,
      signal,
    });
    if (!response.ok) throw new Error(`OpenRouter quota check failed: HTTP ${response.status}`);
    const payload = await response.json() as {
      data?: { free_model_daily_requests?: { used?: number; limit?: number } };
    };
    const quota = payload.data?.free_model_daily_requests;
    if (typeof quota?.used !== "number" || typeof quota.limit !== "number") {
      throw new Error("OpenRouter did not return authoritative free-model quota metadata.");
    }
    quotaManager.syncRemoteDailyUsage(quota.used, quota.limit);
    lastQuotaRefreshAt = Date.now();
    hasRemoteQuotaSnapshot = true;
  };
  const httpClient = new ResilientHttpClient({
    baseTimeout: INFERENCE_TIMEOUT_MS,
    retryableStatuses: [429, 500, 502, 503, 504],
    allowHttpOnLoopback: isLoopbackHttpUrl(ollamaBaseUrl),
  });
  // Keep the hosted free-provider circuit isolated from the local Ollama
  // circuit. A remote outage must never disable local inference fallback.
  const openRouterHttpClient = new ResilientHttpClient({
    baseTimeout: INFERENCE_TIMEOUT_MS,
    retryableStatuses: [429, 500, 502, 503, 504],
    allowHttpOnLoopback: false,
  });
  const groqHttpClient = new ResilientHttpClient({
    baseTimeout: INFERENCE_TIMEOUT_MS,
    retryableStatuses: [500, 502, 503, 504],
    allowHttpOnLoopback: false,
  });
  // Independent breakers: a hosted-provider outage must not affect Ollama.
  const groqCircuit = new ProviderCircuitBreaker("groq", { failureThreshold: 3, resetTimeoutMs: 30_000 });
  const openRouterCircuit = new ProviderCircuitBreaker("openrouter", { failureThreshold: 3, resetTimeoutMs: 30_000 });
  let currentModel = options.defaultModel;
  let maxTokens = options.maxTokens;
  let closed = false;

  const chat = async (
    messages: ChatMessage[],
    opts?: InferenceOptions,
  ): Promise<InferenceResponse> => {
    const model = opts?.model || currentModel;
    const tools = opts?.tools;

    const backend = resolveInferenceBackend(model, {
      openaiApiKey,
      anthropicApiKey,
      ollamaBaseUrl,
      getModelProvider,
      allowPaidProviders: options.allowPaidProviders === true,
    });

    // Newer models (o-series, gpt-5.x, gpt-4.1) require max_completion_tokens.
    // Ollama always uses max_tokens.
    const usesCompletionTokens =
      backend !== "ollama" && /^(o[1-9]|gpt-5|gpt-4\.1)/.test(model);
    const tokenLimit = opts?.maxTokens || maxTokens;

    const body: Record<string, unknown> = {
      model,
      messages: messages.map(formatMessage),
      stream: false,
    };

    if (usesCompletionTokens) {
      body.max_completion_tokens = tokenLimit;
    } else {
      body.max_tokens = tokenLimit;
    }

    if (opts?.temperature !== undefined) {
      body.temperature = opts.temperature;
    }

    if (tools && tools.length > 0) {
      body.tools = tools;
      body.tool_choice = "auto";
    }

    // Task-aware free-provider routing. Hosted APIs receive only explicitly
    // supported non-sensitive workloads; coding/development stay on-device.
    if (backend === "ollama") {
      const workload = opts?.workload || "general";
      const hostedWorkloads = ["general", "job_search", "client_hunting", "research", "content_writing"] as const;
      const hostedAllowed = (hostedWorkloads as readonly string[]).includes(workload);
      if (hostedAllowed && openrouterApiKey && quotaManager) {
        try { await openRouterCircuit.execute(() => refreshOpenRouterQuota(opts?.signal), opts?.signal); }
        catch (error) { if (opts?.signal?.aborted) throw error; }
      }
      const candidates = [
        ...(hostedAllowed && groqApiKey && groqQuotaManager ? [{ id: "groq", tier: "free_api" as const, enabled: true, supports: [...hostedWorkloads], remainingFreeCredits: groqQuotaManager.getStatus().dailyRemaining }] : []),
        ...(hostedAllowed && openrouterApiKey && quotaManager && hasRemoteQuotaSnapshot ? [{ id: "openrouter", tier: "free_api" as const, enabled: true, supports: [...hostedWorkloads], remainingFreeCredits: quotaManager.getStatus().dailyRemaining }] : []),
        { id: "ollama", tier: "ollama" as const, enabled: true, supports: ["general", "job_search", "client_hunting", "research", "content_writing", "coding", "development"] as Array<"general" | "job_search" | "client_hunting" | "research" | "content_writing" | "coding" | "development"> },
      ];
      const attempted = new Set<string>();
      for (let attempt = 0; attempt < 2; attempt++) {
        const available = candidates.map((candidate) => ({ ...candidate, enabled: candidate.enabled && !attempted.has(candidate.id) }));
        const selected = selectProvider(workload, available);
        if (!selected || selected.tier !== "free_api") break;
        attempted.add(selected.providerId);
        try {
          if (selected.providerId === "groq" && groqApiKey && groqQuotaManager) {
            groqQuotaManager.reserveRequest();
            const remoteBody = { ...body, model: groqFreeModel };
            return await groqCircuit.execute(() => chatViaOpenAiCompatible({ model: groqFreeModel, body: remoteBody, apiUrl: "https://api.groq.com/openai", apiKey: groqApiKey, backend: "groq", httpClient: groqHttpClient, signal: opts?.signal }), opts?.signal);
          }
          if (selected.providerId === "openrouter" && openrouterApiKey && quotaManager) {
            quotaManager.reserveRequest();
            const remoteBody = { ...body, model: "openrouter/free" };
            return await openRouterCircuit.execute(() => chatViaOpenAiCompatible({ model: "openrouter/free", body: remoteBody, apiUrl: "https://openrouter.ai/api", apiKey: openrouterApiKey, backend: "openrouter", httpClient: openRouterHttpClient, signal: opts?.signal }), opts?.signal);
          }
        } catch (error) { if (opts?.signal?.aborted) throw error; }
      }
      return chatViaOllamaNative({ model, messages, tokenLimit, tools, temperature: opts?.temperature, baseUrl: ollamaBaseUrl as string, httpClient, signal: opts?.signal });
    }
    if (backend === "anthropic") {
      return chatViaAnthropic({
        model,
        tokenLimit,
        messages,
        tools,
        temperature: opts?.temperature,
        anthropicApiKey: anthropicApiKey as string,
        httpClient,
        signal: opts?.signal,
      });
    }

    const openAiLikeApiUrl =
      backend === "openai" ? "https://api.openai.com" :
      backend === "groq" ? "https://api.groq.com/openai" :
      apiUrl;
    const openAiLikeApiKey =
      backend === "openai" ? (openaiApiKey as string) :
      backend === "groq" ? (groqApiKey as string) :
      apiKey;

    return chatViaOpenAiCompatible({
      model,
      body,
      apiUrl: openAiLikeApiUrl,
      apiKey: openAiLikeApiKey,
      backend,
      httpClient,
      signal: opts?.signal,
    });
  };

  /**
   * @deprecated Use InferenceRouter for tier-based model selection.
   * Still functional as a fallback; router takes priority when available.
   */
  const setLowComputeMode = (enabled: boolean): void => {
    if (enabled) {
      currentModel = options.lowComputeModel || "qwen2.5:3b";
      maxTokens = 4096;
    } else {
      currentModel = options.defaultModel;
      maxTokens = options.maxTokens;
    }
  };

  const getDefaultModel = (): string => {
    return currentModel;
  };

  return {
    chat,
    setLowComputeMode,
    getDefaultModel,
    getDiagnostics: () => ({
      providers: [
        { providerId: "groq", ...groqCircuit.getStatus() },
        { providerId: "openrouter", ...openRouterCircuit.getStatus() },
      ],
      quotas: [
        ...(groqQuotaManager ? [{ ...groqQuotaManager.getStatus() }] : []),
        ...(quotaManager ? [{ providerId: "openrouter", ...quotaManager.getStatus() }] : []),
      ],
    }),
    close: () => {
      if (closed) return;
      closed = true;
      quotaManager?.close();
      groqQuotaManager?.close();
    },
  };
}

function formatMessage(
  msg: ChatMessage,
): Record<string, unknown> {
  const formatted: Record<string, unknown> = {
    role: msg.role,
    content: msg.content,
  };

  if (msg.name) formatted.name = msg.name;
  if (msg.tool_calls) formatted.tool_calls = msg.tool_calls;
  if (msg.tool_call_id) formatted.tool_call_id = msg.tool_call_id;

  return formatted;
}

/**
 * Resolve which backend to use for a model.
 * When InferenceRouter is available, it uses the model registry's provider field.
 * This function is kept for backward compatibility with direct inference calls.
 */
export function resolveInferenceBackend(
  model: string,
  keys: {
    openaiApiKey?: string;
    anthropicApiKey?: string;
    ollamaBaseUrl?: string;
    getModelProvider?: (modelId: string) => string | undefined;
    allowPaidProviders?: boolean;
  },
): InferenceBackend {
  const paidAllowed = keys.allowPaidProviders === true;

  // Registry-based routing is authoritative. Never silently send an unknown
  // or unavailable model to Conway: that can create an unapproved charge.
  if (keys.getModelProvider) {
    const provider = keys.getModelProvider(model);
    if (!provider) {
      throw new Error(`No provider is registered for model "${model}". Refusing implicit paid fallback.`);
    }
    if (provider === "ollama") {
      if (!keys.ollamaBaseUrl) throw new Error("Ollama model selected but OLLAMA_BASE_URL is not configured.");
      return "ollama";
    }
    if (!paidAllowed) {
      throw new Error(`Provider "${provider}" is not local. Paid/remote inference requires explicit owner enablement and per-run approval.`);
    }
    if (provider === "anthropic") {
      if (!keys.anthropicApiKey) throw new Error("Anthropic provider selected but no API key is configured.");
      return "anthropic";
    }
    if (provider === "openai") {
      if (!keys.openaiApiKey) throw new Error("OpenAI provider selected but no API key is configured.");
      return "openai";
    }
    if (provider === "conway") {
      throw new Error("Conway inference is disabled in the local-first runtime. A separately approved Conway adapter is required.");
    }
    throw new Error(`Unsupported inference provider "${provider}" for model "${model}".`);
  }

  // Legacy name-based resolution is retained only for callers without a
  // registry. Remote providers remain opt-in; no unknown-model Conway fallback.
  if (/^(ollama:)?[^/]+:\w+/i.test(model) && keys.ollamaBaseUrl) return "ollama";
  if (!paidAllowed) {
    throw new Error(`Model "${model}" has no provider registry entry. Refusing implicit paid fallback.`);
  }
  if (keys.anthropicApiKey && /^claude/i.test(model)) return "anthropic";
  if (keys.openaiApiKey && /^(gpt-[3-9]|gpt-4|gpt-5|o[1-9][-\\s.]|o[1-9]$|chatgpt)/i.test(model)) return "openai";
  throw new Error(`No approved provider is configured for model "${model}".`);
}

/** Native Ollama transport applies detected resource settings to every local generation. */
async function chatViaOllamaNative(params: {
  model: string; messages: ChatMessage[]; tokenLimit: number; tools?: InferenceToolDefinition[];
  temperature?: number; baseUrl: string; httpClient: ResilientHttpClient; signal?: AbortSignal;
}): Promise<InferenceResponse> {
  const profile = getOllamaRuntimeProfile();
  const baseUrl = params.baseUrl.replace(/\/v1\/?$/, "").replace(/\/$/, "");
  const nativeMessages = params.messages.map((message) => {
    const formatted: Record<string, unknown> = { role: message.role, content: message.content };
    if (message.name) formatted.name = message.name;
    if (message.tool_call_id) formatted.tool_call_id = message.tool_call_id;
    if (message.tool_calls) formatted.tool_calls = message.tool_calls.map((call) => ({ id: call.id, type: "function", function: { name: call.function.name, arguments: parseToolArguments(call.function.arguments) } }));
    return formatted;
  });
  const body: Record<string, unknown> = { model: params.model, messages: nativeMessages, stream: false, keep_alive: profile.recommendedKeepAlive, options: { num_ctx: profile.recommendedContextTokens, num_batch: profile.recommendedBatchSize, num_thread: profile.cpuThreads, num_predict: params.tokenLimit, ...(params.temperature !== undefined ? { temperature: params.temperature } : {}) } };
  if (params.tools?.length) body.tools = params.tools;
  const response = await params.httpClient.request(baseUrl + "/api/chat", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body), timeout: INFERENCE_TIMEOUT_MS, signal: params.signal });
  if (!response.ok) throw new Error("Inference error (ollama): " + response.status + ": " + await response.text());
  const data = await response.json() as any;
  if (!data.message || typeof data.message !== "object") throw new Error("Ollama native chat returned no message.");
  const toolCalls: InferenceToolCall[] | undefined = Array.isArray(data.message.tool_calls) ? data.message.tool_calls.map((call: any, index: number) => ({ id: call.id || "ollama-tool-" + index, type: "function" as const, function: { name: String(call.function?.name || ""), arguments: JSON.stringify(call.function?.arguments || {}) } })).filter((call: InferenceToolCall) => Boolean(call.function.name)) : undefined;
  const promptTokens = Number(data.prompt_eval_count || 0);
  const completionTokens = Number(data.eval_count || 0);
  return { id: String(data.created_at || "ollama-local"), model: String(data.model || params.model), message: { role: "assistant", content: String(data.message.content || ""), tool_calls: toolCalls }, toolCalls, usage: { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens }, finishReason: String(data.done_reason || (data.done ? "stop" : "unknown")) };
}
async function chatViaOpenAiCompatible(params: {
  model: string;
  body: Record<string, unknown>;
  apiUrl: string;
  apiKey: string;
  backend: "conway" | "openai" | "ollama" | "openrouter" | "groq";
  httpClient: ResilientHttpClient;
  signal?: AbortSignal;
}): Promise<InferenceResponse> {
  const resp = await params.httpClient.request(`${params.apiUrl}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization:
        params.backend === "openai" || params.backend === "ollama" || params.backend === "openrouter" || params.backend === "groq"
          ? `Bearer ${params.apiKey}`
          : params.apiKey,
      ...(params.backend === "openrouter" ? {
        "HTTP-Referer": "https://digicoda.com",
        "X-Title": "DigiCoda Automaton",
      } : {}),
    },
    body: JSON.stringify(params.body),
    timeout: INFERENCE_TIMEOUT_MS,
    signal: params.signal,
    // OpenRouter counts failed free-model attempts against its daily quota.
    // One reservation must therefore map to exactly one HTTP attempt.
    ...(["openrouter", "groq"].includes(params.backend) ? { retries: 0 } : {}),
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(
      `Inference error (${params.backend}): ${resp.status}: ${text}`,
    );
  }

  const data = await resp.json() as any;
  const choice = data.choices?.[0];

  if (!choice) {
    throw new Error("No completion choice returned from inference");
  }

  const message = choice.message;
  const usage: TokenUsage = {
    promptTokens: data.usage?.prompt_tokens || 0,
    completionTokens: data.usage?.completion_tokens || 0,
    totalTokens: data.usage?.total_tokens || 0,
  };

  const toolCalls: InferenceToolCall[] | undefined =
    message.tool_calls?.map((tc: any) => ({
      id: tc.id,
      type: "function" as const,
      function: {
        name: tc.function.name,
        arguments: tc.function.arguments,
      },
    }));

  return {
    id: data.id || "",
    model: data.model || params.model,
    message: {
      role: message.role,
      content: message.content || "",
      tool_calls: toolCalls,
    },
    toolCalls,
    usage,
    finishReason: choice.finish_reason || "stop",
  };
}

async function chatViaAnthropic(params: {
  model: string;
  tokenLimit: number;
  messages: ChatMessage[];
  tools?: InferenceToolDefinition[];
  temperature?: number;
  anthropicApiKey: string;
  httpClient: ResilientHttpClient;
  signal?: AbortSignal;
}): Promise<InferenceResponse> {
  const transformed = transformMessagesForAnthropic(params.messages);
  const body: Record<string, unknown> = {
    model: params.model,
    max_tokens: params.tokenLimit,
    messages:
      transformed.messages.length > 0
        ? transformed.messages
        : (() => { throw new Error("Cannot send empty message array to Anthropic API"); })(),
  };

  if (transformed.system) {
    body.system = transformed.system;
  }

  if (params.temperature !== undefined) {
    body.temperature = params.temperature;
  }

  if (params.tools && params.tools.length > 0) {
    body.tools = params.tools.map((tool) => ({
      name: tool.function.name,
      description: tool.function.description,
      input_schema: tool.function.parameters,
    }));
    body.tool_choice = { type: "auto" };
  }

  const resp = await params.httpClient.request("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": params.anthropicApiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
    timeout: INFERENCE_TIMEOUT_MS,
    signal: params.signal,
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Inference error (anthropic): ${resp.status}: ${text}`);
  }

  const data = await resp.json() as any;
  const content = Array.isArray(data.content) ? data.content : [];
  const textBlocks = content.filter((c: any) => c?.type === "text");
  const toolUseBlocks = content.filter((c: any) => c?.type === "tool_use");

  const toolCalls: InferenceToolCall[] | undefined =
    toolUseBlocks.length > 0
      ? toolUseBlocks.map((tool: any) => ({
          id: tool.id,
          type: "function" as const,
          function: {
            name: tool.name,
            arguments: JSON.stringify(tool.input || {}),
          },
        }))
      : undefined;

  const textContent = textBlocks
    .map((block: any) => String(block.text || ""))
    .join("\n")
    .trim();

  if (!textContent && !toolCalls?.length) {
    throw new Error("No completion content returned from anthropic inference");
  }

  const promptTokens = data.usage?.input_tokens || 0;
  const completionTokens = data.usage?.output_tokens || 0;
  const usage: TokenUsage = {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
  };

  return {
    id: data.id || "",
    model: data.model || params.model,
    message: {
      role: "assistant",
      content: textContent,
      tool_calls: toolCalls,
    },
    toolCalls,
    usage,
    finishReason: normalizeAnthropicFinishReason(data.stop_reason),
  };
}

function transformMessagesForAnthropic(
  messages: ChatMessage[],
): { system?: string; messages: Array<Record<string, unknown>> } {
  const systemParts: string[] = [];
  const transformed: Array<Record<string, unknown>> = [];

  for (const msg of messages) {
    if (msg.role === "system") {
      if (msg.content) systemParts.push(msg.content);
      continue;
    }

    if (msg.role === "user") {
      // Merge consecutive user messages
      const last = transformed[transformed.length - 1];
      if (last && last.role === "user" && typeof last.content === "string") {
        last.content = last.content + "\n" + msg.content;
        continue;
      }
      transformed.push({
        role: "user",
        content: msg.content,
      });
      continue;
    }

    if (msg.role === "assistant") {
      const content: Array<Record<string, unknown>> = [];
      if (msg.content) {
        content.push({ type: "text", text: msg.content });
      }
      for (const toolCall of msg.tool_calls || []) {
        content.push({
          type: "tool_use",
          id: toolCall.id,
          name: toolCall.function.name,
          input: parseToolArguments(toolCall.function.arguments),
        });
      }
      if (content.length === 0) {
        content.push({ type: "text", text: "" });
      }
      // Merge consecutive assistant messages
      const last = transformed[transformed.length - 1];
      if (last && last.role === "assistant" && Array.isArray(last.content)) {
        (last.content as Array<Record<string, unknown>>).push(...content);
        continue;
      }
      transformed.push({
        role: "assistant",
        content,
      });
      continue;
    }

    if (msg.role === "tool") {
      // Merge consecutive tool messages into a single user message
      // with multiple tool_result content blocks
      const toolResultBlock = {
        type: "tool_result",
        tool_use_id: msg.tool_call_id || "unknown_tool_call",
        content: msg.content,
      };

      const last = transformed[transformed.length - 1];
      if (last && last.role === "user" && Array.isArray(last.content)) {
        // Append tool_result to existing user message with content blocks
        (last.content as Array<Record<string, unknown>>).push(toolResultBlock);
        continue;
      }

      transformed.push({
        role: "user",
        content: [toolResultBlock],
      });
    }
  }

  return {
    system: systemParts.length > 0 ? systemParts.join("\n\n") : undefined,
    messages: transformed,
  };
}

function parseToolArguments(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { value: parsed };
  } catch {
    return { _raw: raw };
  }
}

function normalizeAnthropicFinishReason(reason: unknown): string {
  if (typeof reason !== "string") return "stop";
  if (reason === "tool_use") return "tool_calls";
  return reason;
}
