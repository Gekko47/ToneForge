/**
 * In-memory cache of validated segment profiles (Batch 37 / W4.5).
 *
 * Keyed by text hash and length plus every version that shapes an answer and
 * the provider and model that gave it. Never persisted or logged; the owner
 * clears it on consent revoke, document switch and disposal.
 */
import { createSessionCache, type SessionCache } from "../../../shared/utils/sessionCache";
import { TONE_CACHE_MAX_ENTRIES, TONE_REGISTRY_VERSION } from "../constants";
import type { ToneSegment } from "../segment/segmenter";
import { TONE_QUESTIONS_VERSION } from "./decisionReading";
import { TONE_PROMPT_VERSION } from "./prompts";
import { TONE_RESPONSE_SCHEMA_VERSION, type ModelSegment } from "./responseSchema";

export type ToneModelCache = SessionCache<string, ModelSegment>;

export function createToneModelCache(now?: () => number): ToneModelCache {
  return createSessionCache<string, ModelSegment>({
    maxEntries: TONE_CACHE_MAX_ENTRIES,
    ...(now === undefined ? {} : { now }),
  });
}

export function toneCacheKey(
  segment: ToneSegment,
  identity: { provider: string; model: string; sectionContext: string },
): string {
  return JSON.stringify([
    segment.textHash,
    segment.text.length,
    identity.sectionContext,
    TONE_PROMPT_VERSION,
    TONE_QUESTIONS_VERSION,
    TONE_RESPONSE_SCHEMA_VERSION,
    TONE_REGISTRY_VERSION,
    identity.provider,
    identity.model,
  ]);
}

/** Evidence is stored against the text, so re-address it to the current segment. */
export function rebindSegment(entry: ModelSegment, segmentId: string): ModelSegment {
  return {
    ...entry,
    dimensions: entry.dimensions.map((dimension) => ({
      ...dimension,
      evidence: dimension.evidence.map((span) => ({ ...span, segmentId })),
    })),
  };
}
