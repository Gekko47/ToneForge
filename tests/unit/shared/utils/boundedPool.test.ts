import { describe, expect, it } from "vitest";
import { runPool } from "../../../../src/shared/utils/boundedPool";

function deferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
};

describe("runPool", () => {
  it("returns results in input order despite out-of-order completion and caps concurrency", async () => {
    const gates = [deferred<string>(), deferred<string>(), deferred<string>()];
    const started: number[] = [];
    let active = 0;
    let maxActive = 0;
    const tasks = [0, 1, 2].map((index) => async (): Promise<string> => {
      started.push(index);
      active += 1;
      maxActive = Math.max(maxActive, active);
      try {
        return await gates[index]!.promise;
      } finally {
        active -= 1;
      }
    });

    const run = runPool(tasks, { concurrency: 2 });
    await flush();
    expect(started).toEqual([0, 1]);
    expect(maxActive).toBe(2);

    gates[1]!.resolve("second");
    await flush();
    expect(started).toEqual([0, 1, 2]);

    gates[2]!.resolve("third");
    gates[0]!.resolve("first");

    await expect(run).resolves.toEqual(["first", "second", "third"]);
    expect(maxActive).toBe(2);
  });

  it("resolves an empty task list and rejects an invalid concurrency", async () => {
    await expect(runPool([], { concurrency: 1 })).resolves.toEqual([]);
    for (const concurrency of [0, -1, 1.5, Number.NaN]) {
      await expect(runPool([], { concurrency })).rejects.toBeInstanceOf(RangeError);
    }
  });

  it("aborts in-flight signals, stops scheduling queued tasks and rejects AbortError", async () => {
    const controller = new AbortController();
    const gates = [deferred<string>(), deferred<string>(), deferred<string>()];
    const started: number[] = [];
    const signals: AbortSignal[] = [];
    const tasks = [0, 1, 2].map((index) => async (signal: AbortSignal): Promise<string> => {
      started.push(index);
      signals.push(signal);
      return gates[index]!.promise;
    });

    const run = runPool(tasks, { concurrency: 2, signal: controller.signal });
    await flush();
    expect(started).toEqual([0, 1]);

    controller.abort();
    await expect(run).rejects.toMatchObject({ name: "AbortError" });
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(true);

    await flush();
    expect(started).toEqual([0, 1]);
    gates[0]!.resolve("late");
    gates[1]!.resolve("late");
  });

  it("rejects without starting any task when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    let calls = 0;
    const tasks = [
      async (): Promise<string> => {
        calls += 1;
        return "never";
      },
    ];

    await expect(
      runPool(tasks, { concurrency: 2, signal: controller.signal }),
    ).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(calls).toBe(0);
  });

  it("rejects on a task failure, aborts siblings and stops scheduling", async () => {
    const failure = new Error("task failed");
    const gates = [deferred<string>(), deferred<string>(), deferred<string>()];
    const started: number[] = [];
    const signals: AbortSignal[] = [];
    const tasks = [0, 1, 2].map((index) => async (signal: AbortSignal): Promise<string> => {
      started.push(index);
      signals.push(signal);
      return gates[index]!.promise;
    });

    const run = runPool(tasks, { concurrency: 2 });
    await flush();
    expect(started).toEqual([0, 1]);

    gates[0]!.reject(failure);
    await expect(run).rejects.toBe(failure);
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(true);

    gates[1]!.resolve("ignored");
    await flush();
    expect(started).toEqual([0, 1]);
  });
});
