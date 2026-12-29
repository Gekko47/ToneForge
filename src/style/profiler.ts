/**
 * Semantic style profiler.
 *
 * Builds a StyleProfile from a captured writing sample by combining deterministic
 * measurements with an LLM-derived semantic profile. Raw text is only sent to
 * the LLM when the caller explicitly opts in.
 *
 * Boundary rule: this module is semantic, not deterministic. It may import from
 * ai/providers and ai/prompts, but it must not access Office or mutate the
 * document directly.
 */

import { z } from "zod";
import { buildProfilePromptV2 } from "../ai/prompts/profilePrompts";
import {
  parseSemanticStyleExtraction,
  type ExtractionRefusal,
} from "../analysis/semantic/semanticStyleExtraction";
import { createLlmRegistry } from "../ai/providers/registry";
import { LlmError, type LlmSemanticProvider } from "../ai/providers/LlmProvider";
import { parseModelJson } from "../ai/providers/modelJson";
import { withRetry } from "../ai/providers/retry";
import { createEmptyProfile, type StyleProfile } from "../core/domain/StyleProfile";
import { computeMeasuredProfile } from "./metrics";
import type { CapturedSample } from "./sampleCapture";

const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_BASE_DELAY_MS = 250;
const DEFAULT_MAX_DELAY_MS = 1000;

export interface ProfileOptions {
  /** Explicit consent to send raw sample text to the LLM. */
  includeRawText: true;
  constraints?: string[];
  signal?: AbortSignal;
  registry?: LlmSemanticProvider;
  name?: string;
}

/** Thrown when a provider's answer cannot be used, carrying the reason. */
export class StyleExtractionError extends Error {
  readonly refusal: ExtractionRefusal;
  constructor(refusal: ExtractionRefusal) {
    super(refusal.message);
    this.name = "StyleExtractionError";
    this.refusal = refusal;
  }
}

/**
 * Build a StyleProfile from a captured sample.
 *
 * The caller must pass `includeRawText: true` to authorize sending the raw
 * sample to the LLM. The prompt builder enforces this gate before any network
 * request is made.
 */
export async function buildStyleProfile(
  sample: CapturedSample,
  opts: ProfileOptions,
): Promise<StyleProfile> {
  const prompt = buildProfilePromptV2(sample.text, opts.constraints ?? [], {
    includeRawText: opts.includeRawText,
  });

  const registry = opts.registry ?? createLlmRegistry();

  const response = await withRetry(
    () =>
      registry.profile({
        prompt,
        temperature: 0,
        jsonObject: true,
        ...(opts.signal ? { signal: opts.signal } : {}),
      }),
    {
      maxRetries: DEFAULT_MAX_RETRIES,
      baseDelayMs: DEFAULT_BASE_DELAY_MS,
      maxDelayMs: DEFAULT_MAX_DELAY_MS,
      isRetryable: (err: unknown) => {
        if (err instanceof LlmError) return err.retryable;
        return !opts.signal?.aborted;
      },
    },
  );

  // Models put a fence or a sentence round the object they were asked for.
  const parsed = parseModelJson(response.text, z.record(z.string(), z.unknown()));
  if (parsed === null) throw new Error("Style profile response is not valid JSON");

  /*
   * `buildStyleProfile` sends the V2 prompt and accepts only a strict V2 answer:
   * every group required, no defaults, and a factual-leakage check against the
   * sample that was sent. A refusal — including a V1-shaped answer that fails the
   * strict extraction schema — is thrown as `StyleExtractionError` so the pane can
   * show what went wrong rather than a generic provider failure. There is no V1
   * fallback; a V1 answer is rejected rather than silently migrated.
   */
  const semantic = (() => {
    const outcome = parseSemanticStyleExtraction(parsed, sample.text);
    if (!outcome.ok) throw new StyleExtractionError(outcome.refusal);
    return outcome.value;
  })();
  const measured = computeMeasuredProfile(sample.text);
  const profile = createEmptyProfile(opts.name ?? "Style profile");

  return {
    ...profile,
    measured,
    semantic,
  };
}
