import { describe, expect, it } from "vitest";
import { FREE_INFERENCE_PROVIDERS, getEnabledFreeInferenceProviders, isFreeInferenceProviderEnabled } from "./free-provider-registry.js";

describe("free inference provider registry", () => {
  it("keeps every hosted free provider disabled by default", () => {
    expect(getEnabledFreeInferenceProviders({})).toEqual([]);
    expect(FREE_INFERENCE_PROVIDERS.every((provider) => provider.enabledByDefault === false && provider.paidFallback === false)).toBe(true);
  });
  it("requires an API key, explicit opt-in, and free-plan confirmation for Groq", () => {
    const groq = FREE_INFERENCE_PROVIDERS.find((provider) => provider.id === "groq")!;
    expect(isFreeInferenceProviderEnabled(groq, { GROQ_API_KEY: "secret" })).toBe(false);
    expect(isFreeInferenceProviderEnabled(groq, { GROQ_API_KEY: "secret", AUTOMATON_ENABLE_GROQ_FREE: "1" })).toBe(false);
    expect(isFreeInferenceProviderEnabled(groq, { AUTOMATON_ENABLE_GROQ_FREE: "1", AUTOMATON_CONFIRM_GROQ_FREE_PLAN: "1" })).toBe(false);
    expect(isFreeInferenceProviderEnabled(groq, { GROQ_API_KEY: "secret", AUTOMATON_ENABLE_GROQ_FREE: "1", AUTOMATON_CONFIRM_GROQ_FREE_PLAN: "1" })).toBe(false);
    expect(isFreeInferenceProviderEnabled(groq, { GROQ_API_KEY: "secret", AUTOMATON_ENABLE_GROQ_FREE: "1", AUTOMATON_CONFIRM_GROQ_FREE_PLAN: "1", AUTOMATON_ALLOW_GROQ_NON_SENSITIVE_PROMPTS: "1" })).toBe(true);
  });
  it("does not expose providers with whitespace-only credentials", () => {
    const groq = FREE_INFERENCE_PROVIDERS.find((provider) => provider.id === "groq")!;
    expect(isFreeInferenceProviderEnabled(groq, { GROQ_API_KEY: "  ", AUTOMATON_ENABLE_GROQ_FREE: "1", AUTOMATON_CONFIRM_GROQ_FREE_PLAN: "1", AUTOMATON_ALLOW_GROQ_NON_SENSITIVE_PROMPTS: "1" })).toBe(false);
  });
});
