import { z } from "zod";
import type { PersistedState } from "../../core/state/index";
import { isAllowedGatewayOrigin } from "../../shared/utils/gatewayOrigin";

/**
 * Pure settings contracts for the split Settings sections.
 *
 * These stay free of Office, LLM, and UI imports so they can be unit tested
 * directly: validation, normalization, and draft/baseline comparison are pure
 * data functions, and the React layer only renders their results.
 */

import type { ModelCatalog, ModelDescriptor, ProviderId } from "../../core/domain/index";

/**
 * The OpenRouter API base the add-in is configured to use.
 *
 * The add-in never calls this origin directly: the key is submitted to the
 * gateway, which is the component that talks to OpenRouter. The value is shown
 * and prefilled so the user can see and, if their account requires it, point at
 * a different OpenRouter-compatible endpoint without hunting for it.
 */
export const OPENROUTER_DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";

/**
 * Where each company's key is used. The service on this computer calls it; the add-in
 * never does. Only OpenRouter's can be changed, for an account that needs another.
 */
export const PROVIDER_BASE_URL: Record<Exclude<ProviderId, "mock">, string> = {
  openrouter: OPENROUTER_DEFAULT_BASE_URL,
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com/v1",
};

export interface ProviderOption {
  key: ProviderId;
  text: string;
  /** How the credential reaches the provider, stated plainly for the user. */
  authNote: string;
  /**
   * Why this provider cannot be selected right now, or `null` when it can.
   *
   * A provider the runtime cannot reach is shown with its reason rather than
   * hidden or offered. Offering it and failing later is the same defect as a
   * disabled Apply that refuses on click (ADR-0060).
   */
  unavailableReason: string | null;
}

export const PROVIDER_OPTIONS: ProviderOption[] = [
  {
    key: "mock",
    text: "Mock (offline)",
    authNote: "No network call. ToneForge answers from its built-in offline stub.",
    unavailableReason: null,
  },
  {
    key: "openrouter",
    text: "OpenRouter",
    authNote: "You supply the key. It is sent once and not stored.",
    unavailableReason: null,
  },
  {
    key: "openai",
    text: "OpenAI",
    authNote: "You supply the key. It is sent once and not stored.",
    unavailableReason: null,
  },
  {
    key: "anthropic",
    text: "Claude (Anthropic)",
    authNote: "You supply the key. It is sent once and not stored.",
    unavailableReason: null,
  },
];

export function isProviderAvailable(provider: ProviderId): boolean {
  return providerOption(provider).unavailableReason === null;
}

export function providerOption(provider: ProviderId): ProviderOption {
  return (
    PROVIDER_OPTIONS.find((option) => option.key === provider) ??
    // The offline stub is the fail-closed default: an unknown provider must
    // never be described as though it were a usable remote one.
    (PROVIDER_OPTIONS[0] as ProviderOption)
  );
}

/** A company's name as people know it, from the name the code uses. */
export function providerLabel(name: string): string {
  return PROVIDER_OPTIONS.find(({ key }) => key === name)?.text ?? name;
}

/** The companies a person can connect with their own key. */
export const CONNECTABLE_PROVIDERS = Object.keys(PROVIDER_BASE_URL) as Exclude<
  ProviderId,
  "mock"
>[];

/**
 * Why the consistency consent is a separate control, in the user's own terms.
 *
 * Kept beside the model rather than only in documentation so the reason travels
 * with the thing it justifies. Someone reading Settings and nothing else should
 * still be able to see why this toggle is not covered by the two above it.
 */
export const CONSISTENCY_CONSENT_EXPLANATION =
  "Substance sends the whole document to a language model. This consent is separate from Selection and other permissions.";

export const LlmSettingsDraftSchema = z.object({
  openAiBaseUrl: z.string(),
  openAiModel: z.string(),
  llmProvider: z.enum(["openai", "anthropic", "openrouter", "mock"]),
  consistencyReviewConsent: z.boolean(),
  semanticOptIn: z.boolean(),
  toneReviewConsent: z.boolean(),
});

export type LlmSettingsDraft = z.infer<typeof LlmSettingsDraftSchema>;

export function toLlmDraft(settings: PersistedState["settings"]): LlmSettingsDraft {
  return {
    openAiBaseUrl: settings.openAiBaseUrl ?? "",
    openAiModel: settings.openAiModel ?? "",
    llmProvider: settings.llmProvider,
    consistencyReviewConsent: settings.consistencyReviewConsent,
    semanticOptIn: settings.semanticOptIn,
    toneReviewConsent: settings.toneReviewConsent,
  };
}

/** Trim persisted text so an untrimmed input never leaves a section falsely dirty. */
export function normalizeLlmDraft(draft: LlmSettingsDraft): LlmSettingsDraft {
  return {
    ...draft,
    openAiBaseUrl: draft.openAiBaseUrl.trim(),
    openAiModel: draft.openAiModel.trim(),
  };
}

export function isLlmDraftDirty(draft: LlmSettingsDraft, baseline: LlmSettingsDraft): boolean {
  return JSON.stringify(draft) !== JSON.stringify(baseline);
}

/**
 * Validate the OpenRouter API base the gateway will call upstream.
 *
 * Unlike the broker URL, this one is a public remote endpoint, so the rule is
 * HTTPS-only rather than loopback-only. Credentials, fragments, and query
 * strings are still refused: a key pasted into a URL would otherwise end up in
 * the request line, in proxy logs, and in browser history. Raw `?`/`#` markers
 * are rejected before parsing, because a bare trailing `?` or `#` leaves
 * `url.search`/`url.hash` empty yet is not a form the broker accepts.
 */
export function validateOpenRouterBaseUrl(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) return "OpenRouter base URL is required.";
  if (/[\\\u0000-\u001f\u007f]/.test(trimmed)) {
    return "OpenRouter base URL is not a valid URL.";
  }
  if (/[?#]/.test(trimmed)) {
    return "OpenRouter base URL must not contain credentials, a query, or a fragment.";
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return "OpenRouter base URL is not a valid URL.";
  }
  if (url.protocol !== "https:") {
    return "OpenRouter base URL must use HTTPS.";
  }
  if (url.username !== "" || url.password !== "" || url.hash !== "" || url.search !== "") {
    return "OpenRouter base URL must not contain credentials, a query, or a fragment.";
  }
  return null;
}

/**
 * A minimal shape check on a submitted key.
 *
 * This never inspects the value beyond length and whitespace: the point is to
 * catch an obvious paste mistake before it crosses the network, not to
 * second-guess a credential that only the provider can validate.
 */
export function validateApiKeyInput(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) return "An API key is required.";
  if (/\s/.test(trimmed)) return "An API key must not contain whitespace.";
  if (trimmed.length < 16) return "That does not look like a complete API key.";
  return null;
}

/** A model the user may actually pick, given the current connection. */
export interface ModelDropdownOption {
  key: string;
  text: string;
  /** Shown next to the model so a user can judge the trade-off. */
  detail: string;
}

/**
 * Models that ToneForge has been run with, on invented and published reports. The runs are
 * in `docs/test-record.md`. Add one only with a recorded run; tested is not the same as proven.
 */
const TESTED_MODELS: Partial<Record<ProviderId, readonly string[]>> = {
  openrouter: ["openai/gpt-oss-120b", "typesafe/jev-1.16"],
};
export const isTestedModel = (provider: ProviderId, modelId: string): boolean =>
  TESTED_MODELS[provider]?.includes(modelId) === true;

/** OpenRouter lists what each model can do. No other company's list says. */
export const cannotKeepFormat = (provider: ProviderId, model: ModelDescriptor): boolean =>
  provider === "openrouter" && !model.supportsStructuredOutput && !answersOnlyQuestions(model);

/** A decision model returns answers to set questions and no text. */
export function answersOnlyQuestions(model: ModelDescriptor): boolean {
  return model.outputModalities.length === 1 && model.outputModalities[0] === "decisions";
}

/**
 * Turn a fetched catalog into dropdown options.
 *
 * A deprecated model stays visible but is labelled and sorted last: silently
 * hiding a model a user's existing configuration names would make their saved
 * selection appear to have vanished.
 */
export function buildModelOptions(models: ModelDescriptor[]): ModelDropdownOption[] {
  return [...models]
    .sort((left, right) => {
      if (left.deprecated !== right.deprecated) return left.deprecated ? 1 : -1;
      return left.id.localeCompare(right.id);
    })
    .map((model) => {
      const context = model.contextWindow ? `${Math.round(model.contextWindow / 1000)}k ctx` : "";
      const flags = [
        model.supportsTools ? "tools" : null,
        model.supportsStructuredOutput ? "structured" : null,
        model.supportsReasoning ? "reasoning" : null,
      ].filter((flag): flag is string => flag !== null);
      return {
        key: model.id,
        text: model.deprecated ? `${model.displayName} (deprecated)` : model.displayName,
        detail: [model.id, context, ...flags].filter((part) => part.length > 0).join(" · "),
      };
    });
}

/** Whether a model id is one the provider currently offers. */
export function isSelectableModel(
  catalog: ModelCatalog | null,
  modelId: string,
  options: ModelDropdownOption[],
): boolean {
  if (catalog === null) return false;
  return options.some((option) => option.key === modelId);
}

/**
 * The broker base URL is a local development endpoint. It must be an HTTP(S)
 * loopback URL with no embedded credentials, query string, or fragment, so a
 * production URL or a credential-bearing URL can never be persisted by accident.
 */
export function validateBrokerBaseUrl(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return "That is not a web address.";
  }
  const schemeOk = url.protocol === "http:" || url.protocol === "https:";
  if (!schemeOk || !isAllowedGatewayOrigin(trimmed)) {
    return "Use the address of the service on this computer, with no key or query in it.";
  }
  return null;
}

/**
 * Produce the next persisted settings for a saved LLM draft. Empty optional
 * fields are removed rather than persisted as blank strings.
 */
export function applyLlmDraft(
  current: PersistedState["settings"],
  draft: LlmSettingsDraft,
): PersistedState["settings"] {
  const normalized = normalizeLlmDraft(draft);
  const next: PersistedState["settings"] = {
    ...current,
    llmProvider: normalized.llmProvider,
    consistencyReviewConsent: normalized.consistencyReviewConsent,
    semanticOptIn: normalized.semanticOptIn,
    toneReviewConsent: normalized.toneReviewConsent,
  };
  if (normalized.openAiBaseUrl) next.openAiBaseUrl = normalized.openAiBaseUrl;
  else delete next.openAiBaseUrl;
  if (normalized.openAiModel) next.openAiModel = normalized.openAiModel;
  else delete next.openAiModel;
  return next;
}
