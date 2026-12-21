/**
 * Bounded-concurrency task pool.
 *
 * Runs at most `concurrency` tasks at once, resolves with results in input
 * order, and rejects with an AbortError when the caller's signal aborts —
 * stopping further scheduling and forwarding the abort to in-flight tasks.
 * Each task receives the pool's signal, which is aborted on caller abort or
 * when a sibling fails so no abandoned work keeps running.
 *
 * Pure in-memory scheduling only: no host, storage or logging.
 */

export type PoolTask<T> = (signal: AbortSignal) => Promise<T>;

export interface PoolOptions {
  concurrency: number;
  signal?: AbortSignal;
}

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

function assertConcurrency(concurrency: number): void {
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError("runPool concurrency must be a positive integer");
  }
}

export async function runPool<T>(
  tasks: readonly PoolTask<T>[],
  options: PoolOptions,
): Promise<T[]> {
  assertConcurrency(options.concurrency);
  const callerSignal = options.signal;
  if (callerSignal?.aborted === true) throw abortError();
  if (tasks.length === 0) return [];

  const controller = new AbortController();
  const results: T[] = new Array<T>(tasks.length);
  let active = 0;
  let nextIndex = 0;
  let settled = false;

  return new Promise<T[]>((resolve, reject) => {
    const cleanup = (): void => {
      callerSignal?.removeEventListener("abort", onCallerAbort);
    };
    const settleReject = (reason: unknown): void => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(reason);
    };
    const settleResolve = (): void => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(results);
    };
    const onCallerAbort = (): void => {
      controller.abort(callerSignal?.reason);
      settleReject(abortError());
    };
    const pump = (): void => {
      if (settled) return;
      while (active < options.concurrency && nextIndex < tasks.length) {
        const index = nextIndex;
        nextIndex += 1;
        const task = tasks[index];
        if (task === undefined) continue;
        active += 1;
        void Promise.resolve()
          .then(() => task(controller.signal))
          .then(
            (value) => {
              if (settled) return;
              results[index] = value;
              active -= 1;
              pump();
            },
            (error: unknown) => {
              if (settled) return;
              controller.abort();
              settleReject(error);
            },
          );
      }
      if (!settled && active === 0 && nextIndex >= tasks.length) settleResolve();
    };
    callerSignal?.addEventListener("abort", onCallerAbort, { once: true });
    pump();
  });
}
