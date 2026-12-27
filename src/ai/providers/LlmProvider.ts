/**
 * Provider-agnostic LLM interface.
 * Deterministic engines never call this; only semantic analysis does,
 * and only where interpretation is required (Roadmap "AI only where necessary").
 */

/**
 * A question with fixed answers, for a decision model.
 *
 * Such a model writes no text: it returns how likely "true" is, or which option fits.
 */
export type TypedQuestion =
  | { readonly type: "noul"; readonly instructions: string }
  | {
      readonly type: "choice";
      readonly instructions: string;
      /** Each permitted answer, with what it means. */
      readonly criteria: Readonly<Record<string, string>>;
    };

export interface LlmRequest {
  prompt: string;
  /** Asked of a decision model about `prompt`. Any other model ignores it. */
  questions?: Readonly<Record<string, TypedQuestion>>;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  /** The reply must be one JSON object. A provider that can hold a model to that does. */
  jsonObject?: boolean;
  signal?: AbortSignal;
  /** Set by a caller that times the call; see `providerCallScheduler`. */
  onStart?: () => void;
}

/**
 * One provider call's timing, so a slow or hanging review can be attributed.
 *
 * `headersMs` is the wait for the provider to answer at all; `bodyMs` is the time
 * to read and parse what it sent. A request that never answers leaves both unset,
 * with the whole attempt in `durationMs` — a different fault from a provider that
 * answers and then streams slowly, where the time sits in `bodyMs`.
 */
export interface LlmAttemptTiming {
  /** Milliseconds the attempt itself took, from send to parsed response. */
  durationMs: number;
  /** Milliseconds waited before this attempt; zero for the first. */
  waitMs: number;
  /** Whether the attempt resolved or threw. */
  outcome: "ok" | "error";
  /** Milliseconds until the response headers arrived, when a request was sent. */
  headersMs?: number;
  /** Milliseconds to read and parse the body, when one arrived. */
  bodyMs?: number;
  /**
   * The HTTP status a response carried, when one arrived.
   *
   * Present even on a failure status, and absent when no response did — which is how
   * a report tells "the provider answered with an error" apart from "the provider
   * never answered at all".
   */
  status?: number;
}

export interface LlmResponse {
  text: string;
  model: string;
  /** True when the provider said it stopped at its output limit; false when it said it finished. */
  truncated?: boolean;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
  /**
   * Per-attempt timings, when the adapter retried.
   *
   * Reported here rather than inferred by the caller, because the adapter is the
   * only layer that knows how many calls one request cost and how long each waited.
   */
  attemptTimings?: LlmAttemptTiming[];
  /**
   * How many provider calls this response cost, when the adapter retried.
   *
   * Reported by the adapter because it is the layer that retries — an engine on
   * top of it cannot see the calls it did not make. Optional, and absent from a
   * provider that reports nothing, so the engine reads it as "one unless told
   * otherwise" rather than inventing a number.
   */
  attempt?: number;
}

export interface LlmProvider {
  readonly name: string;
  /** True for a decision model, which answers `questions` and nothing else. */
  readonly answersQuestions?: boolean;
  complete(request: LlmRequest): Promise<LlmResponse>;
  stream?(request: LlmRequest): AsyncIterable<string>;
  redact?(text: string): string;
}

/**
 * High-level helpers that delegate to `complete()` with AbortSignal passthrough.
 * Concrete adapters implement `complete()`; these helpers provide the
 * `profile()` and `review()` contract.
 *
 * `deviations()` and `rewrite()` are retired (ADR-0055): the old semantic
 * deviation/rewrite surfaces are gone, and the semantic review path returns one
 * assessment and at most one proposed revision through `review()`.
 *
 * Both helpers are the same shape for a reason. A helper that transformed its
 * request, or swallowed the signal, would be a second implementation of the
 * provider contract in a file that looks like a convenience.
 */
export interface LlmSemanticProvider extends LlmProvider {
  profile(request: LlmRequest): Promise<LlmResponse>;
  /** Semantic Review: assessment and proposed revision in one response. */
  review(request: LlmRequest): Promise<LlmResponse>;
}

export class LlmError extends Error {
  constructor(
    message: string,
    public readonly provider: string,
    public readonly retryable: boolean,
    /**
     * The HTTP status the gateway answered with, when the failure was one.
     *
     * Carried so a caller can tell "your credentials were refused" from "the
     * provider is busy" without reading the message — which is redacted, and
     * worded for a log rather than for a decision. Explicitly `| undefined`
     * rather than optional, so a transport failure can state that there was no
     * status at all.
     */
    public readonly status: number | undefined = undefined,
    /**
     * How long the provider asked the caller to wait, when it said so.
     *
     * The provider's own answer to "when may I try again" beats any backoff this
     * add-in invents, and honouring it is what turns a rate limit from a guess into
     * a wait that is long enough.
     */
    public readonly retryAfterMs: number | undefined = undefined,
    /**
     * Per-attempt timings, when the failure happened after one or more attempts.
     *
     * A failure is where this matters most: a request that hangs until its own
     * timeout and is retried has a shape — several equal, long attempts — that the
     * caller cannot otherwise see, because it only receives the final throw.
     */
    public readonly attemptTimings: readonly LlmAttemptTiming[] | undefined = undefined,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

/**
 * Mixin that adds the two semantic helpers to any LlmProvider.
 * Both delegate to `complete()` and pass through `request.signal`.
 *
 * Assigned rather than spread so the provider's own `complete` keeps its `this`.
 */
export function withSemanticHelpers<T extends LlmProvider>(provider: T): T & LlmSemanticProvider {
  const p = provider as T & LlmSemanticProvider;
  const helpers = ["profile", "review"] as const;
  helpers.forEach((helper) => {
    (p as unknown as Record<string, (r: LlmRequest) => Promise<LlmResponse>>)[helper] = (
      request: LlmRequest,
    ) => p.complete(request);
  });
  return p as T & LlmSemanticProvider;
}
