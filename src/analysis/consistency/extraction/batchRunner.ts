/**
 * One extraction batch: cache lookup, provider call with timeout/retry and
 * strict response parsing.
 *
 * Kept apart from `batchExtractor.ts` so the batch pass can wire bounded
 * concurrency and batch-order merging without pushing that file over its line
 * cap. Every call is cache-aware: only a validated response is cached, keyed
 * by batch-text hash, prompt/schema versions, provider and model; nothing is
 * persisted or logged with document text.
 */

import { LlmError, type LlmProvider } from "../../../ai/providers/LlmProvider";
import { requestTimeoutMs } from "../../../ai/providers/requestTimeout";
import { looksTruncated } from "../../../ai/providers/truncation";
import { callProvider, DEFAULT_MAX_RETRIES, type CallSettings } from "../callProvider";
import { extractionCacheKey, type CachedExtractionBatch, type ExtractionCache } from "../constants";
import { consistencyDebugLog } from "../debugLog";
import type { ExtractionBatch } from "./batch";
import { buildExtractionPrompt } from "./prompt";
import { readExtractionResponse } from "./readResponse";

/**
 * `rejected`: the model answered with something unreadable. `unanswered`: the
 * provider gave no answer after every retry. `cut-off`: the answer stopped
 * before it was finished, so what it holds is not the whole batch.
 */
export type BatchOutcome =
  | { kind: "rejected"; reason: string }
  | { kind: "unanswered"; reason: string }
  | { kind: "cut-off"; reason: string }
  | ({ kind: "parsed" } & CachedExtractionBatch);

export interface BatchExtractionSettings extends CallSettings {
  cache?: ExtractionCache | undefined;
  model: string;
}

/** The batch's own section identity and paragraph text, never the whole doc. */
function batchCacheText(batch: ExtractionBatch): string {
  return [
    batch.sectionTitle,
    batch.sectionPath.join(" > "),
    ...batch.paragraphs.map((paragraph) => `${paragraph.paragraphId}\t${paragraph.text}`),
  ].join("\n");
}

export function extractionCancellationError(provider: LlmProvider): LlmError {
  return new LlmError("Extraction cancelled by caller", provider.name, false);
}

/**
 * The model that produced the batch, never the provider name.
 *
 * A provider response names the model it actually served; the request model is
 * the fallback when an adapter cannot report one. `unknown` is the last resort
 * and keeps `ExtractionMetadataSchema.modelId` non-empty.
 */
function extractionModelId(responseModel: string, requestModel: string): string {
  const fromResponse = responseModel.trim();
  if (fromResponse.length > 0 && fromResponse.toLowerCase() !== "unknown") return fromResponse;
  const fromRequest = requestModel.trim();
  return fromRequest.length > 0 ? fromRequest : "unknown";
}

export async function extractOneBatch(
  provider: LlmProvider,
  batch: ExtractionBatch,
  settings: BatchExtractionSettings,
  signal: AbortSignal,
): Promise<BatchOutcome> {
  if (signal.aborted) throw extractionCancellationError(provider);
  const cacheKey =
    settings.cache === undefined
      ? undefined
      : extractionCacheKey({
          batchText: batchCacheText(batch),
          provider: provider.name,
          model: settings.model,
        });
  if (settings.cache !== undefined && cacheKey !== undefined) {
    const cached = settings.cache.get(cacheKey);
    if (cached !== undefined) {
      consistencyDebugLog("extraction-cache-hit", {
        batchId: batch.batchId,
        provider: provider.name,
        model: cached.modelId,
      });
      return { kind: "parsed", ...cached };
    }
  }
  const prompt = buildExtractionPrompt(batch, { includeRawText: true });
  const timeoutMs = settings.timeoutMs ?? requestTimeoutMs(prompt.length);
  consistencyDebugLog("extraction-request", {
    batchId: batch.batchId,
    provider: provider.name,
    promptChars: prompt.length,
    timeoutMs,
    signalAborted: signal.aborted,
  });
  const response = await callProvider(
    provider,
    { prompt, temperature: 0, jsonObject: true },
    settings,
    signal,
  );
  consistencyDebugLog("extraction-response", {
    batchId: batch.batchId,
    provider: provider.name,
    responseChars: response.text.length,
    model: response.model,
    usage: response.usage,
    retryCount: settings.maxRetries ?? DEFAULT_MAX_RETRIES,
  });
  if (looksTruncated(response)) return { kind: "cut-off", reason: "the reply was cut off" };
  const parsed = readExtractionResponse(response.text);
  if (!parsed.ok) return { kind: "rejected", reason: parsed.reason };
  const modelId = extractionModelId(response.model, settings.model);
  const read = { response: parsed.response, refusedClaims: parsed.refusedClaims, modelId };
  if (settings.cache !== undefined && cacheKey !== undefined) settings.cache.set(cacheKey, read);
  return { kind: "parsed", ...read };
}
