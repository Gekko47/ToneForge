/**
 * Shared consistency-engine constants and the extraction session-cache key.
 *
 * The cache keys are in-memory only: a batch is keyed by a hash of its own
 * text plus the prompt/schema versions, provider and model. No document text is
 * part of a key, log line or persisted record.
 */

import { hashText } from "../../shared/utils/text";
import { createSessionCache, type SessionCache } from "../../shared/utils/sessionCache";
import type { ExtractionResponse } from "./extraction/prompt";

/** Maximum concurrent extraction batch calls (UNCALIBRATED). */
export const CONSISTENCY_EXTRACTION_CONCURRENCY = 6;

/** Maximum concurrent decision requests. */
export const CONSISTENCY_DECISION_CONCURRENCY = 6;

/** Versions that invalidate cached extraction responses when they change. */
export const CONSISTENCY_EXTRACTION_PROMPT_VERSION = "extraction-v5";
export const CONSISTENCY_EXTRACTION_SCHEMA_VERSION = "extraction-schema-v3";

/** Bounded in-memory batch cache size; never persisted. */
export const CONSISTENCY_EXTRACTION_CACHE_MAX_ENTRIES = 256;

/** A validated batch response with the model that produced it. */
export interface CachedExtractionBatch {
  readonly response: ExtractionResponse;
  /** Why each unreadable claim was refused; kept so a cached batch still counts them. */
  readonly refusedClaims: readonly string[];
  readonly modelId: string;
}

/** Validated extraction-batch responses, scoped to one review session. */
export type ExtractionCache = SessionCache<string, CachedExtractionBatch>;

export function createExtractionCache(): ExtractionCache {
  return createSessionCache<string, CachedExtractionBatch>({
    maxEntries: CONSISTENCY_EXTRACTION_CACHE_MAX_ENTRIES,
  });
}

/**
 * Cache key for one batch: hash(batch text) + versions + provider + model.
 * `batchText` must be the batch's own section/paragraph text, never the whole
 * document, so editing one paragraph re-sends only its batch.
 */
export function extractionCacheKey(input: {
  batchText: string;
  provider: string;
  model: string;
}): string {
  return [
    hashText(input.batchText),
    CONSISTENCY_EXTRACTION_PROMPT_VERSION,
    CONSISTENCY_EXTRACTION_SCHEMA_VERSION,
    input.provider,
    input.model,
  ].join("|");
}

/** Most confirmation calls one run may make (Batch 48). */
export const CONSISTENCY_CONFIRMATION_CAP = 30;
