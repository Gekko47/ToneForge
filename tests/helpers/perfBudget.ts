/**
 * Performance budget helpers (Batch 3 / W0.3).
 *
 * Perf guards are engineering ceilings, not release targets. A median is
 * measured with `performance.now()` over repeated runs and compared against the
 * budget multiplied by a tolerance to absorb CI noise. Setting `TF_PERF=skip`
 * locally disables the assertion; CI never sets it and no recorded baseline
 * may rely on a skipped run.
 *
 * `npm run test` and `npm run test:budgets` enforce every budget. `npm run test:coverage` only records,
 * because instrumentation about doubles the time and says nothing of the engine.
 */

export const PERFORMANCE_MEDIAN_RUNS = 5;
export const DEFAULT_PERF_TOLERANCE = 2;

/** True when the developer explicitly opted out of local perf guards. */
export function perfGuardsSkipped(): boolean {
  return typeof process !== "undefined" && process.env.TF_PERF === "skip";
}

/** True in the coverage run, where the added instrumentation is most of what is timed. */
export function isCoverageRun(): boolean {
  return typeof process !== "undefined" && process.env.npm_lifecycle_event === "test:coverage";
}

function medianOf(values: readonly number[]): number {
  if (values.length === 0) throw new Error("measureMedian requires at least one run");
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle] ?? 0;
  const lower = sorted[middle - 1] ?? 0;
  const upper = sorted[middle] ?? 0;
  return (lower + upper) / 2;
}

/**
 * Run `fn` sequentially `runs` times and return the median wall time in ms.
 * Accepts sync or async functions; each call is awaited before timing ends.
 */
export async function measureMedian(
  fn: () => void | Promise<void>,
  runs: number = PERFORMANCE_MEDIAN_RUNS,
): Promise<number> {
  if (!Number.isInteger(runs) || runs < 1) {
    throw new RangeError(`runs must be a positive integer, received ${runs}`);
  }
  const durations: number[] = [];
  let completed = 0;
  while (completed < runs) {
    const started = performance.now();
    await fn();
    durations.push(performance.now() - started);
    completed += 1;
  }
  return medianOf(durations);
}

/**
 * Assert a measured median stays within `budgetMs × tolerance`.
 *
 * The failure message names the stage, the measured median, the budget and the
 * tolerance so a CI failure is readable without opening the test. Under
 * `TF_PERF=skip`, and in the coverage run, it returns without claiming a pass or a fail.
 */
export function expectWithinBudget(
  medianMs: number,
  budgetMs: number,
  tolerance: number = DEFAULT_PERF_TOLERANCE,
  stage: string = "performance stage",
): void {
  if (perfGuardsSkipped() || isCoverageRun()) return;
  const limit = budgetMs * tolerance;
  if (Number.isFinite(medianMs) && medianMs <= limit) return;
  throw new Error(
    `${stage}: median ${medianMs.toFixed(2)} ms exceeds budget ${budgetMs.toFixed(2)} ms × ${tolerance} tolerance (${limit.toFixed(2)} ms)`,
  );
}
