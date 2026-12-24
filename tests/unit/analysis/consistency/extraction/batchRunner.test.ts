import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LlmError,
  type LlmProvider,
  type LlmResponse,
} from "../../../../../src/ai/providers/LlmProvider";
import { buildExtractionBatches } from "../../../../../src/analysis/consistency/extraction/batch";
import { extractOneBatch } from "../../../../../src/analysis/consistency/extraction/batchRunner";
import { extractClaims } from "../../../../../src/analysis/consistency/extraction/batchExtractor";

const DOCUMENT = {
  revision: "doc-extract",
  text: "## Programme\n\nThe contractor reported a six-week delay.",
  sections: ["Programme"],
};

function onlyBatch() {
  const batch = buildExtractionBatches(DOCUMENT)[0];
  if (batch === undefined) throw new Error("expected one extraction batch");
  return batch;
}

function settled<T>(promise: Promise<T>): Promise<unknown> {
  return promise.catch((error: unknown) => error);
}

describe("extraction batch retry and timeout", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("stops retrying when the caller aborts during the backoff wait", async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(1);
    const controller = new AbortController();
    let calls = 0;
    const provider: LlmProvider = {
      name: "flaky",
      complete: async (): Promise<LlmResponse> => {
        calls += 1;
        throw new LlmError("transient failure", "flaky", true);
      },
    };

    const result = extractClaims(
      provider,
      buildExtractionBatches(DOCUMENT),
      { documentId: "doc-extract", text: DOCUMENT.text, reviewSessionId: "session-extract" },
      { signal: controller.signal, maxRetries: 3, baseDelayMs: 10_000, maxDelayMs: 10_000 },
    );
    const rejection = expect(result).rejects.toThrow("Extraction cancelled by caller");
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toBe(1);

    controller.abort();
    await rejection;
    expect(calls).toBe(1);
  });

  it("aborts the provider request when an attempt times out", async () => {
    let observedSignal: AbortSignal | undefined;
    const provider: LlmProvider = {
      name: "hanging",
      complete: (request) => {
        observedSignal = request.signal;
        return new Promise<LlmResponse>(() => {});
      },
    };

    const caught = await settled(
      extractOneBatch(
        provider,
        onlyBatch(),
        { model: "test", timeoutMs: 15, maxRetries: 0 },
        new AbortController().signal,
      ),
    );

    expect(caught).toBeInstanceOf(LlmError);
    expect((caught as LlmError).retryable).toBe(true);
    expect(observedSignal?.aborted).toBe(true);
  });

  it("retries an internal timeout and succeeds on the next attempt", async () => {
    const signals: (AbortSignal | undefined)[] = [];
    let calls = 0;
    const provider: LlmProvider = {
      name: "slow-then-ok",
      complete: (request) => {
        calls += 1;
        signals.push(request.signal);
        if (calls === 1) return new Promise<LlmResponse>(() => {});
        return Promise.resolve({ text: JSON.stringify({ claims: [] }), model: "slow-then-ok" });
      },
    };

    const outcome = await extractOneBatch(
      provider,
      onlyBatch(),
      { model: "test", timeoutMs: 15, maxRetries: 1, baseDelayMs: 0, maxDelayMs: 0 },
      new AbortController().signal,
    );

    expect(outcome.kind).toBe("parsed");
    expect(calls).toBe(2);
    expect(signals[0]?.aborted).toBe(true);
  });

  it("links the caller signal to the in-flight provider request", async () => {
    let observedSignal: AbortSignal | undefined;
    let started: (() => void) | undefined;
    const providerStarted = new Promise<void>((resolve) => {
      started = resolve;
    });
    const provider: LlmProvider = {
      name: "slow",
      complete: (request) => {
        observedSignal = request.signal;
        started?.();
        return new Promise<LlmResponse>((_resolve, reject) => {
          request.signal?.addEventListener("abort", () => {
            reject(new LlmError("aborted", "slow", false));
          });
        });
      },
    };
    const controller = new AbortController();

    const pending = settled(
      extractOneBatch(
        provider,
        onlyBatch(),
        { model: "test", timeoutMs: 5_000, maxRetries: 2 },
        controller.signal,
      ),
    );
    await providerStarted;
    controller.abort();

    const caught = await pending;
    expect(caught).toBeInstanceOf(LlmError);
    expect(observedSignal?.aborted).toBe(true);
  });
});
