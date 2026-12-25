/**
 * FIFO provider-call scheduler and a structural scheduled-provider wrapper.
 *
 * A permit is held only while one `complete()` call is running: queued calls
 * wait in FIFO order, an aborted queued call is removed and rejects with an
 * AbortError without consuming a slot, and the permit is released when the
 * call settles (so a retry reacquires a permit for each attempt and backoff
 * holds none). The wrapper is structural and imports no `ai/` module, so this
 * shared utility stays independent of the provider layer; no key, prompt or
 * response is logged or persisted.
 */

export interface ProviderCallScheduler {
  readonly maxConcurrent: number;
  run<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T>;
}

export interface SchedulableRequest {
  signal?: AbortSignal;
  /** Called when the call leaves the queue and its provider time begins. */
  onStart?: () => void;
}

/**
 * Structural provider contract for the wrapper.
 *
 * `complete` accepts `never` so any concrete provider request type satisfies
 * the constraint without importing it; the wrapper only reads `signal`.
 */
export interface SchedulableProvider {
  readonly name: string;
  complete(request: never): Promise<unknown>;
}

interface PendingTask {
  readonly task: () => Promise<unknown>;
  readonly resolve: (value: unknown) => void;
  readonly reject: (reason: unknown) => void;
  readonly signal: AbortSignal | undefined;
  onAbort: (() => void) | undefined;
}

const scheduledProviders = new WeakSet<object>();

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

function isAbortSignal(value: unknown): value is AbortSignal {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as AbortSignal).aborted === "boolean" &&
    typeof (value as AbortSignal).addEventListener === "function"
  );
}

function requestSignal(request: unknown): AbortSignal | undefined {
  if (typeof request !== "object" || request === null) return undefined;
  const signal = (request as { signal?: unknown }).signal;
  return isAbortSignal(signal) ? signal : undefined;
}

function clearAbortListener(entry: PendingTask): void {
  if (entry.signal !== undefined && entry.onAbort !== undefined) {
    entry.signal.removeEventListener("abort", entry.onAbort);
  }
  entry.onAbort = undefined;
}

export function createProviderCallScheduler(maxConcurrent: number): ProviderCallScheduler {
  if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1) {
    throw new RangeError("createProviderCallScheduler maxConcurrent must be a positive integer");
  }
  let active = 0;
  const queue: PendingTask[] = [];

  const start = (entry: PendingTask): void => {
    clearAbortListener(entry);
    active += 1;
    let pending: Promise<unknown>;
    try {
      pending = Promise.resolve(entry.task());
    } catch (error: unknown) {
      pending = Promise.reject(error);
    }
    void pending.then(
      (value) => {
        active -= 1;
        entry.resolve(value);
        pump();
      },
      (error: unknown) => {
        active -= 1;
        entry.reject(error);
        pump();
      },
    );
  };

  const pump = (): void => {
    while (active < maxConcurrent && queue.length > 0) {
      const entry = queue.shift();
      if (entry === undefined) break;
      if (entry.signal?.aborted === true) {
        clearAbortListener(entry);
        entry.reject(abortError());
        continue;
      }
      start(entry);
    }
  };

  const enqueue = (entry: PendingTask): void => {
    const signal = entry.signal;
    if (signal !== undefined) {
      const onAbort = (): void => {
        const index = queue.indexOf(entry);
        if (index >= 0) queue.splice(index, 1);
        entry.onAbort = undefined;
        entry.reject(abortError());
      };
      entry.onAbort = onAbort;
      signal.addEventListener("abort", onAbort, { once: true });
    }
    queue.push(entry);
  };

  return {
    maxConcurrent,
    run<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
      if (signal?.aborted === true) return Promise.reject(abortError());
      return new Promise<T>((resolve, reject) => {
        const entry: PendingTask = {
          task: () => task(),
          resolve: (value) => resolve(value as T),
          reject,
          signal,
          onAbort: undefined,
        };
        enqueue(entry);
        pump();
      });
    },
  };
}

/** Whether this provider already takes a permit for every call. */
export function isScheduledProvider(provider: object): boolean {
  return scheduledProviders.has(provider);
}

/**
 * Start a timeout when the provider call starts: when its permit is granted for
 * a scheduled provider, at once for any other. Queued time is not provider time.
 */
export function startWithProviderCall(
  provider: object,
  request: SchedulableRequest,
  start: () => void,
): void {
  if (isScheduledProvider(provider)) request.onStart = start;
  else start();
}

export function withScheduledProvider<P extends SchedulableProvider>(
  provider: P,
  scheduler: ProviderCallScheduler,
): P {
  if ((typeof provider !== "object" && typeof provider !== "function") || provider === null) {
    throw new TypeError("withScheduledProvider requires a provider object");
  }
  if (scheduledProviders.has(provider)) {
    throw new Error("Provider is already scheduled; never wrap a scheduled provider twice");
  }
  if (typeof (provider as { complete?: unknown }).complete !== "function") {
    throw new TypeError("withScheduledProvider requires a provider with complete()");
  }
  const complete = (request: unknown): Promise<unknown> =>
    scheduler.run(() => {
      (request as SchedulableRequest | null | undefined)?.onStart?.();
      return (provider.complete as (value: unknown) => Promise<unknown>)(request);
    }, requestSignal(request));
  const scheduled = new Proxy(provider, {
    get(target, property): unknown {
      if (property === "complete") return complete;
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  scheduledProviders.add(scheduled);
  return scheduled;
}
