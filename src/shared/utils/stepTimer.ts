/**
 * Debug timing for the steps between an edit and the Style findings.
 *
 * Written through `logger.debug`, so it is silent unless `DEBUG_CONSISTENCY` is set.
 * Records hold step names, durations and counts only, never document text.
 */
import { logger } from "./logger";

let lastChange: number | null = null;

/** Note that Word has just reported a change; later records are measured from it. */
export function noteChange(): void {
  lastChange = performance.now();
}

/** Record that a step has been reached. */
export function markStep(step: string, detail: Record<string, number> = {}): void {
  const sinceChange =
    lastChange === null ? {} : { sinceChangeMs: Math.round(performance.now() - lastChange) };
  logger.debug(`[timing] ${step}`, { ...detail, ...sinceChange });
}

/** Run one step and record how long it took, whether or not it succeeded. */
export async function timed<T>(step: string, run: () => Promise<T>): Promise<T> {
  const started = performance.now();
  try {
    return await run();
  } finally {
    markStep(step, { ms: Math.round(performance.now() - started) });
  }
}
