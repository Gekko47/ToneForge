/**
 * How long to wait for one provider call.
 *
 * A longer prompt legitimately takes longer to answer, so the wait grows with
 * it. The gateway adapter and every engine that times its own calls use this
 * one function: an engine with a shorter wait of its own gives up on exactly
 * the long requests the adapter was prepared to wait for.
 */
export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;

/** The wait for a prompt of this length. `baseMs` is the floor, never lowered. */
export function requestTimeoutMs(
  promptChars: number,
  baseMs: number = DEFAULT_REQUEST_TIMEOUT_MS,
): number {
  const forLength = promptChars > 16_000 ? 60_000 : promptChars > 8_000 ? 45_000 : baseMs;
  return Math.max(baseMs, forLength);
}

/** Shown to the author when a wait runs out. */
export const slowProvider = (timeoutMs: number): string =>
  `The AI provider did not answer within ${Math.round(timeoutMs / 1000)} seconds. Try again.`;
