/**
 * One provider call for a tone stage: per-attempt timeout, bounded retry and
 * caller cancellation. The provider arrives already scheduled, so each attempt
 * takes its own permit and backoff holds none.
 */
import { LlmError, type LlmProvider, type LlmResponse } from "../../../ai/providers/LlmProvider";
import { withRetry } from "../../../ai/providers/retry";
import { startWithProviderCall } from "../../../shared/utils/providerCallScheduler";
import { TONE_MAX_RETRIES } from "../constants";

export interface ModelCallOptions {
  readonly provider: LlmProvider;
  readonly stageTimeoutMs: number;
  readonly signal?: AbortSignal | undefined;
  readonly maxRetries?: number | undefined;
  readonly baseDelayMs?: number | undefined;
  readonly maxDelayMs?: number | undefined;
}

export interface ModelCallRequest {
  readonly prompt: string;
  readonly systemPrompt: string;
  readonly maxTokens: number;
}

export function toneAbortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

async function attempt(options: ModelCallOptions, request: ModelCallRequest): Promise<LlmResponse> {
  const controller = new AbortController();
  const onAbort = (): void => controller.abort(options.signal?.reason);
  options.signal?.addEventListener("abort", onAbort, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const sent = { ...request, temperature: 0, signal: controller.signal };
  const timeout = new Promise<never>((_resolve, reject) => {
    startWithProviderCall(options.provider, sent, () => {
      timer = setTimeout(() => {
        const error = new LlmError(
          `Provider timed out after ${options.stageTimeoutMs}ms`,
          options.provider.name,
          true,
        );
        controller.abort(error);
        reject(error);
      }, options.stageTimeoutMs);
    });
  });
  try {
    return await Promise.race([options.provider.complete(sent), timeout]);
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", onAbort);
  }
}

export async function callToneModel(
  options: ModelCallOptions,
  request: ModelCallRequest,
): Promise<LlmResponse> {
  if (options.signal?.aborted === true) throw toneAbortError();
  return withRetry(() => attempt(options, request), {
    maxRetries: options.maxRetries ?? TONE_MAX_RETRIES,
    baseDelayMs: options.baseDelayMs ?? 250,
    maxDelayMs: options.maxDelayMs ?? 4_000,
    isRetryable: (error) => error instanceof LlmError && error.retryable,
    ...(options.signal === undefined ? {} : { signal: options.signal }),
  });
}

/** A response that used its whole budget, or stopped mid-object. */
export function looksTruncated(response: LlmResponse, maxTokens: number): boolean {
  if ((response.usage?.outputTokens ?? 0) >= maxTokens) return true;
  const body = response.text.trim().replace(/`+$/, "").trim();
  return body.length > 0 && body.includes("{") && !body.endsWith("}");
}
