/**
 * One provider call: its own timeout per attempt, bounded retries, and the caller's
 * cancellation. A hung provider must not block the run.
 *
 * The attempt's controller links the timeout and the caller to the request, so a timeout
 * really stops it. A caller's abort is never retried; an internal timeout is (ADR-0011).
 */
import {
  LlmError,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
} from "../../ai/providers/LlmProvider";
import { requestTimeoutMs } from "../../ai/providers/requestTimeout";
import { withRetry } from "../../ai/providers/retry";
import { startWithProviderCall } from "../../shared/utils/providerCallScheduler";

export interface CallSettings {
  /** A fixed wait per call; without one the wait grows with the prompt. */
  timeoutMs?: number | undefined;
  maxRetries?: number | undefined;
  baseDelayMs?: number | undefined;
  maxDelayMs?: number | undefined;
}

export const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_BASE_DELAY_MS = 250;
const DEFAULT_MAX_DELAY_MS = 4000;

/** Only transient provider failures are retryable. */
export function isTransient(err: unknown): boolean {
  return err instanceof LlmError && err.retryable;
}

export function callProvider(
  provider: LlmProvider,
  request: Omit<LlmRequest, "signal">,
  settings: CallSettings,
  signal: AbortSignal,
): Promise<LlmResponse> {
  const timeoutMs = settings.timeoutMs ?? requestTimeoutMs(request.prompt.length);
  const attempt = (): Promise<LlmResponse> => {
    const controller = new AbortController();
    const onCallerAbort = (): void => controller.abort(signal.reason);
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener("abort", onCallerAbort, { once: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sent: LlmRequest = { ...request, signal: controller.signal };
    const timeout = new Promise<never>((_, reject) => {
      startWithProviderCall(provider, sent, () => {
        timer = setTimeout(() => {
          controller.abort(new Error(`Provider timed out after ${timeoutMs}ms`));
          reject(new LlmError(`Provider timed out after ${timeoutMs}ms`, provider.name, true));
        }, timeoutMs);
      });
    });
    // Nothing is left behind, whether the provider answered or the time ran out.
    return Promise.race([provider.complete(sent), timeout]).finally(() => {
      if (timer !== undefined) clearTimeout(timer);
      signal.removeEventListener("abort", onCallerAbort);
    });
  };
  return withRetry(attempt, {
    maxRetries: settings.maxRetries ?? DEFAULT_MAX_RETRIES,
    baseDelayMs: settings.baseDelayMs ?? DEFAULT_BASE_DELAY_MS,
    maxDelayMs: settings.maxDelayMs ?? DEFAULT_MAX_DELAY_MS,
    isRetryable: isTransient,
    signal,
  });
}
