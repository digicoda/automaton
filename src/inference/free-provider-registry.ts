export type FreeInferenceProviderId = "groq" | "openrouter";

export interface FreeInferenceProviderManifest {
  id: FreeInferenceProviderId;
  name: string;
  baseUrl: string;
  apiKeyEnv: string;
  enableEnv: string;
  confirmationEnv: string;
  /** Separate consent to send non-sensitive prompts to this hosted provider. */
  dataConsentEnv?: string;
  defaultModel: string;
  quotaPolicy: {
    localDailySafetyCeiling: number;
    localPerMinuteSafetyCeiling: number;
    source: "local_safety_ceiling" | "provider_account_metadata";
  };
  dataPolicy: {
    promptTraining: "not_used_by_provider_policy" | "provider_dependent";
    defaultRetention: string;
    sensitiveDataAllowed: false;
  };
  freeOnly: true;
  enabledByDefault: false;
  paidFallback: false;
}

export const FREE_INFERENCE_PROVIDERS: readonly FreeInferenceProviderManifest[] = [
  {
    id: "groq",
    name: "Groq Free Plan",
    baseUrl: "https://api.groq.com/openai/v1",
    apiKeyEnv: "GROQ_API_KEY",
    enableEnv: "AUTOMATON_ENABLE_GROQ_FREE",
    confirmationEnv: "AUTOMATON_CONFIRM_GROQ_FREE_PLAN",
    dataConsentEnv: "AUTOMATON_ALLOW_GROQ_NON_SENSITIVE_PROMPTS",
    defaultModel: "openai/gpt-oss-20b",
    quotaPolicy: {
      localDailySafetyCeiling: 50,
      localPerMinuteSafetyCeiling: 8,
      source: "local_safety_ceiling",
    },
    dataPolicy: {
      promptTraining: "not_used_by_provider_policy",
      defaultRetention: "Inference inputs/outputs are not retained by default; reliability/abuse monitoring may retain them for up to 30 days unless eligible ZDR is enabled.",
      sensitiveDataAllowed: false,
    },
    freeOnly: true,
    enabledByDefault: false,
    paidFallback: false,
  },
  {
    id: "openrouter",
    name: "OpenRouter Free Models",
    baseUrl: "https://openrouter.ai/api",
    apiKeyEnv: "OPENROUTER_API_KEY",
    enableEnv: "AUTOMATON_ENABLE_OPENROUTER_FREE",
    confirmationEnv: "AUTOMATON_ENABLE_OPENROUTER_FREE",
    defaultModel: "openrouter/free",
    quotaPolicy: {
      localDailySafetyCeiling: 50,
      localPerMinuteSafetyCeiling: 20,
      source: "provider_account_metadata",
    },
    dataPolicy: {
      promptTraining: "provider_dependent",
      defaultRetention: "Varies by the selected upstream model provider; inspect model privacy policy.",
      sensitiveDataAllowed: false,
    },
    freeOnly: true,
    enabledByDefault: false,
    paidFallback: false,
  },
] as const;

export function isFreeInferenceProviderEnabled(
  provider: FreeInferenceProviderManifest,
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env[provider.enableEnv] === "1" &&
    env[provider.confirmationEnv] === "1" &&
    (!provider.dataConsentEnv || env[provider.dataConsentEnv] === "1") &&
    typeof env[provider.apiKeyEnv] === "string" &&
    env[provider.apiKeyEnv]!.trim().length > 0;
}

export function getEnabledFreeInferenceProviders(
  env: Record<string, string | undefined> = process.env,
): FreeInferenceProviderManifest[] {
  return FREE_INFERENCE_PROVIDERS.filter((provider) => isFreeInferenceProviderEnabled(provider, env));
}
