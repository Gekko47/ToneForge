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

import { LlmError, type LlmProvider, type LlmRequest } from "../../../ai/providers/LlmProvider";
import { parseModelJson } from "../../../ai/providers/modelJson";
import { withRetry } from "../../../ai/providers/retry";
import { startWithProviderCall } from "../../../shared/utils/providerCallScheduler";
import { extractionCacheKey, type ExtractionCache } from "../constants";
import { consistencyDebugLog } from "../debugLog";
import type { ExtractionBatch } from "./batch";
import { buildExtractionPrompt, ExtractionResponseSchema, type ExtractionResponse } from "./prompt";

export type BatchOutcome =
  | { kind: "rejected"; reason: string }
  | { kind: "parsed"; response: ExtractionResponse; modelId: string };

export interface BatchExtractionSettings {
  cache?: ExtractionCache | undefined;
  model: string;
  timeoutMs: number;
  maxRetries?: number | undefined;
  baseDelayMs?: number | undefined;
  maxDelayMs?: number | undefined;
}

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_BASE_DELAY_MS = 250;
const DEFAULT_MAX_DELAY_MS = 4000;

/** Only transient provider failures are retryable. */
function isRetryable(err: unknown): boolean {
  return err instanceof LlmError && err.retryable;
}

type ParsedResponse = { ok: true; response: ExtractionResponse } | { ok: false; reason: string };

/**
 * Parse one provider response, or say why it was rejected.
 *
 * The response is untrusted model output: it must be valid JSON and it must
 * match the strict extraction schema. Anything else is rejected with a reason
 * that names the first offending field, so the quarantine record is
 * diagnosable on its own.
 */
function parseExtractionResponse(text: string): ParsedResponse {
  // The shared parser tolerates fences and surrounding prose, so a valid
  // response wrapped in ```json is accepted rather than quarantined.
  const tolerant = parseModelJson(text, ExtractionResponseSchema);
  if (tolerant !== null) {
    return { ok: true, response: tolerant };
  }
  // It did not parse. Re-run the strict path to name the first offending
  // field, so the quarantine record stays diagnosable on its own.
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (err) {
    return {
      ok: false,
      reason: `the response was not valid JSON: ${(err as Error).message}`,
    };
  }
  const parsed = ExtractionResponseSchema.safeParse(json);
  const firstIssue = parsed.success ? undefined : parsed.error.issues.at(0);
  const detail =
    firstIssue === undefined
      ? "no issues were reported"
      : `${firstIssue.path.join(".")}: ${firstIssue.message}`;
  return {
    ok: false,
    reason: `the response did not match the extraction schema: ${detail}`,
  };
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
      return { kind: "parsed", response: cached.response, modelId: cached.modelId };
    }
  }
  const prompt = buildExtractionPrompt(batch, { includeRawText: true });
  const timeoutMs = settings.timeoutMs;
  consistencyDebugLog("extraction-request", {
    batchId: batch.batchId,
    provider: provider.name,
    promptChars: prompt.length,
    timeoutMs,
    signalAborted: signal.aborted,
  });
  // Race each attempt against its own timeout: a hung provider must not block
  // the run indefinitely. The attempt controller links the timeout and the
  // caller signal to the in-flight request, so a timeout actually aborts it.
  // Caller cancellation is non-retryable; an internal timeout is retryable
  // (ADR-0011), and withRetry stops retrying when the caller aborts mid-backoff.
  const response = await withRetry(
    () => {
      const attemptController = new AbortController();
      const onCallerAbort = (): void => attemptController.abort(signal.reason);
      if (signal.aborted) {
        attemptController.abort(signal.reason);
      } else {
        signal.addEventListener("abort", onCallerAbort, { once: true });
      }
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      const request: LlmRequest = { prompt, temperature: 0, signal: attemptController.signal };
      const timeout = new Promise<never>((_, reject) => {
        startWithProviderCall(provider, request, () => {
          timeoutId = setTimeout(() => {
            attemptController.abort(new Error(`Provider timed out after ${timeoutMs}ms`));
            reject(new LlmError(`Provider timed out after ${timeoutMs}ms`, provider.name, true));
          }, timeoutMs);
        });
      });
      // Clear the timer and detach the caller listener whether the provider won
      // the race or the timeout fired, so nothing is left behind.
      return Promise.race([provider.complete(request), timeout]).finally(() => {
        if (timeoutId !== undefined) clearTimeout(timeoutId);
        signal.removeEventListener("abort", onCallerAbort);
      });
    },
    {
      maxRetries: settings.maxRetries ?? DEFAULT_MAX_RETRIES,
      baseDelayMs: settings.baseDelayMs ?? DEFAULT_BASE_DELAY_MS,
      maxDelayMs: settings.maxDelayMs ?? DEFAULT_MAX_DELAY_MS,
      isRetryable,
      signal,
    },
  );
  consistencyDebugLog("extraction-response", {
    batchId: batch.batchId,
    provider: provider.name,
    responseChars: response.text.length,
    model: response.model,
    usage: response.usage,
    retryCount: settings.maxRetries ?? DEFAULT_MAX_RETRIES,
  });
  const parsed = parseExtractionResponse(response.text);
  if (!parsed.ok) return { kind: "rejected", reason: parsed.reason };
  const modelId = extractionModelId(response.model, settings.model);
  if (settings.cache !== undefined && cacheKey !== undefined) {
    settings.cache.set(cacheKey, { response: parsed.response, modelId });
  }
  return { kind: "parsed", response: parsed.response, modelId };
}
