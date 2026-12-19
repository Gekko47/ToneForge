import { describe, expect, it } from "vitest";
import {
  applyLlmDraft,
  isLlmDraftDirty,
  markDirty,
  markSaved,
  normalizeLlmDraft,
  toLlmDraft,
  validateBrokerBaseUrl,
  validateOpenRouterBaseUrl,
  type LlmSettingsDraft,
} from "../../../../src/taskpane/settings/settingsModel";
import type { PersistedState } from "../../../../src/core/state/index";

const SETTINGS: PersistedState["settings"] = {
  llmProvider: "mock",
  openAiCredentialMode: "broker",
  consistencyReviewConsent: false,
  semanticOptIn: false,
  toneReviewConsent: false,
  aiConsentRecord: {
    toneReview: { action: "granted", at: "2026-12-19T10:00:00.000Z", via: "run-panel" },
  },
  // Auto-scan is persisted state but is deliberately **not** part of
  // `LlmSettingsDraft`: the provider section projects only the settings it owns,
  // and proving the projection is narrower than the stored shape is one of the
  // things this file checks.
  autoScan: true,
  decisionFallbackPolicy: "unresolved",
};

const DRAFT: LlmSettingsDraft = {
  openAiBaseUrl: "",
  openAiModel: "",
  llmProvider: "openai",
  consistencyReviewConsent: false,
  semanticOptIn: true,
  toneReviewConsent: false,
};

describe("settings model", () => {
  it("projects persisted settings into a draft with empty optional text", () => {
    expect(toLlmDraft(SETTINGS)).toEqual({
      openAiBaseUrl: "",
      openAiModel: "",
      llmProvider: "mock",
      consistencyReviewConsent: false,
      semanticOptIn: false,
      toneReviewConsent: false,
    });
  });

  it("removes blank optional fields instead of persisting empty strings", () => {
    const saved = applyLlmDraft(SETTINGS, DRAFT);
    expect(saved).not.toHaveProperty("openAiBaseUrl");
    expect(saved).not.toHaveProperty("openAiModel");
    expect(saved.llmProvider).toBe("openai");
    expect(saved.consistencyReviewConsent).toBe(false);
    expect(saved.semanticOptIn).toBe(true);
    expect(saved.toneReviewConsent).toBe(false);
    expect(saved.aiConsentRecord).toEqual(SETTINGS.aiConsentRecord);
  });

  it("trims persisted text so an untrimmed draft is not left falsely dirty", () => {
    const padded: LlmSettingsDraft = { ...DRAFT, openAiModel: "  gpt-4o-mini  " };
    const saved = applyLlmDraft(SETTINGS, padded);
    expect(saved.openAiModel).toBe("gpt-4o-mini");
    expect(isLlmDraftDirty(normalizeLlmDraft(padded), normalizeLlmDraft(padded))).toBe(false);
    expect(isLlmDraftDirty(padded, normalizeLlmDraft(padded))).toBe(true);
  });

  it("accepts only loopback broker URLs and rejects production or credential URLs", () => {
    expect(validateBrokerBaseUrl("")).toBeNull();
    expect(validateBrokerBaseUrl("https://localhost:3000/__toneforge/llm/v1")).toBeNull();
    expect(validateBrokerBaseUrl("http://127.0.0.1:3000")).toBeNull();
    expect(validateBrokerBaseUrl("https://api.openai.com/v1")).toContain("loopback");
    expect(validateBrokerBaseUrl("not-a-url")).toContain("valid URL");
    expect(validateBrokerBaseUrl("https://user:pass@localhost:3000")).toContain("loopback");
    expect(validateBrokerBaseUrl("ftp://localhost:3000")).toContain("loopback");
    expect(validateBrokerBaseUrl("http://localhost:3000/#frag")).toContain("loopback");
  });

  it("rejects a loopback broker URL carrying a query string or bare query marker", () => {
    expect(validateBrokerBaseUrl("http://localhost:3000/?debug=1")).toContain("query");
    expect(validateBrokerBaseUrl("http://127.0.0.1:3000?")).toContain("query");
    expect(validateBrokerBaseUrl("http://localhost:3000/#")).toContain("query");
  });

  it("validates the OpenRouter base URL as HTTPS with no raw query or fragment markers", () => {
    expect(validateOpenRouterBaseUrl("https://openrouter.ai/api/v1")).toBeNull();
    expect(validateOpenRouterBaseUrl("http://openrouter.ai/api/v1")).toContain("HTTPS");
    expect(validateOpenRouterBaseUrl("https://openrouter.ai/api/v1?debug=1")).toContain("query");
    expect(validateOpenRouterBaseUrl("https://openrouter.ai/api/v1?")).toContain("query");
    expect(validateOpenRouterBaseUrl("https://openrouter.ai/api/v1#")).toContain("query");
    expect(validateOpenRouterBaseUrl("https://user:pass@openrouter.ai/api/v1")).toContain("query");
  });

  it("keeps section status transitions free of stale flags", () => {
    expect(markDirty()).toEqual({ dirty: true, error: null, savedAt: null });
    const saved = markSaved();
    expect(saved.dirty).toBe(false);
    expect(saved.error).toBeNull();
    expect(typeof saved.savedAt).toBe("string");
  });
});
