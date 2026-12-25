import { describe, expect, it, vi } from "vitest";
import { withRetry } from "../../../../src/ai/providers/retry";
import {
  createProviderCallScheduler,
  startWithProviderCall,
  withScheduledProvider,
} from "../../../../src/shared/utils/providerCallScheduler";
import type { LlmProvider } from "../../../../src/ai/providers/LlmProvider";
import { callToneModel } from "../../../../src/analysis/tone/model/callModel";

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

interface TestRequest {
  prompt: string;
  signal?: AbortSignal;
}

describe("createProviderCallScheduler and withScheduledProvider", () => {
  it("runs calls FIFO under the concurrency limit", async () => {
    const gates = [deferred<string>(), deferred<string>(), deferred<string>()];
    const calls: string[] = [];
    const provider = {
      name: "test",
      complete(request: TestRequest): Promise<string> {
        calls.push(request.prompt);
        const index = request.prompt === "first" ? 0 : request.prompt === "second" ? 1 : 2;
        return gates[index]!.promise;
      },
    };
    const wrapped = withScheduledProvider(provider, createProviderCallScheduler(2));

    const first = wrapped.complete({ prompt: "first" });
    const second = wrapped.complete({ prompt: "second" });
    const third = wrapped.complete({ prompt: "third" });
    await flush();
    expect(calls).toEqual(["first", "second"]);

    gates[1]!.resolve("two");
    await flush();
    expect(calls).toEqual(["first", "second", "third"]);

    gates[0]!.resolve("one");
    gates[2]!.resolve("three");
    await expect(Promise.all([first, second, third])).resolves.toEqual(["one", "two", "three"]);
  });

  it("removes and rejects an aborted queued call without consuming a slot", async () => {
    const gate = deferred<string>();
    const calls: string[] = [];
    const provider = {
      name: "test",
      complete(request: TestRequest): Promise<string> {
        calls.push(request.prompt);
        return request.prompt === "first" ? gate.promise : Promise.resolve("later");
      },
    };
    const wrapped = withScheduledProvider(provider, createProviderCallScheduler(1));
    const first = wrapped.complete({ prompt: "first" });
    const controller = new AbortController();
    const second = wrapped.complete({ prompt: "second", signal: controller.signal });
    const third = wrapped.complete({ prompt: "third" });
    await flush();
    expect(calls).toEqual(["first"]);

    controller.abort();
    await expect(second).rejects.toMatchObject({ name: "AbortError" });
    expect(calls).toEqual(["first"]);

    gate.resolve("one");
    await expect(first).resolves.toBe("one");
    await expect(third).resolves.toBe("later");
    expect(calls).toEqual(["first", "third"]);
  });

  it("rejects a pre-aborted call without invoking the provider and forwards the signal", async () => {
    const requests: TestRequest[] = [];
    const provider = {
      name: "test",
      complete: vi.fn((request: TestRequest): Promise<string> => {
        requests.push(request);
        return Promise.resolve("ok");
      }),
    };
    const wrapped = withScheduledProvider(provider, createProviderCallScheduler(1));
    const controller = new AbortController();
    controller.abort();
    await expect(
      wrapped.complete({ prompt: "x", signal: controller.signal }),
    ).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(provider.complete).not.toHaveBeenCalled();

    const live = new AbortController();
    await expect(wrapped.complete({ prompt: "y", signal: live.signal })).resolves.toBe("ok");
    expect(provider.complete).toHaveBeenCalledTimes(1);
    expect(requests[0]?.signal).toBe(live.signal);
  });

  it("releases the permit when a call rejects so the next call proceeds", async () => {
    const failure = new Error("provider down");
    const calls: string[] = [];
    const provider = {
      name: "test",
      complete(request: TestRequest): Promise<string> {
        calls.push(request.prompt);
        return request.prompt === "first" ? Promise.reject(failure) : Promise.resolve("ok");
      },
    };
    const wrapped = withScheduledProvider(provider, createProviderCallScheduler(1));
    const first = wrapped.complete({ prompt: "first" });
    const second = wrapped.complete({ prompt: "second" });
    await expect(first).rejects.toBe(failure);
    await expect(second).resolves.toBe("ok");
    expect(calls).toEqual(["first", "second"]);
  });

  it("reacquires a permit per retry and holds none during backoff", async () => {
    const events: string[] = [];
    let active = 0;
    let maxActive = 0;
    let attempts = 0;
    const provider = {
      name: "test",
      async complete(request: TestRequest): Promise<string> {
        active += 1;
        maxActive = Math.max(maxActive, active);
        try {
          if (request.prompt === "A") {
            attempts += 1;
            events.push(`A:${attempts}`);
            if (attempts === 1) throw new Error("transient");
            return "A-done";
          }
          events.push("B");
          return "B-done";
        } finally {
          active -= 1;
        }
      },
    };
    const wrapped = withScheduledProvider(provider, createProviderCallScheduler(1));
    const retry = withRetry(() => wrapped.complete({ prompt: "A" }), {
      maxRetries: 1,
      baseDelayMs: 25,
      maxDelayMs: 25,
      random: () => 0.5,
      isRetryable: () => true,
    });
    await vi.waitFor(() => expect(attempts).toBe(1));
    await expect(wrapped.complete({ prompt: "B" })).resolves.toBe("B-done");
    expect(attempts).toBe(1);
    await expect(retry).resolves.toBe("A-done");
    expect(events).toEqual(["A:1", "B", "A:2"]);
    expect(maxActive).toBe(1);
  });

  it("preserves the provider contract and refuses double wrapping", async () => {
    class FakeProvider {
      readonly name = "fake";
      get configured(): boolean {
        return true;
      }
      complete(request: TestRequest): Promise<string> {
        return Promise.resolve(`done:${request.prompt}`);
      }
      redact(text: string): string {
        return text.replace(/secret/g, "[redacted]");
      }
      extra(value: number): number {
        return value * 2;
      }
    }
    const scheduler = createProviderCallScheduler(2);
    const wrapped = withScheduledProvider(new FakeProvider(), scheduler);
    expect(wrapped).toBeInstanceOf(FakeProvider);
    expect(wrapped.name).toBe("fake");
    expect(wrapped.configured).toBe(true);
    expect(wrapped.extra(21)).toBe(42);
    expect(wrapped.redact("secret value")).toBe("[redacted] value");
    await expect(wrapped.complete({ prompt: "x" })).resolves.toBe("done:x");

    expect(() => withScheduledProvider(wrapped, scheduler)).toThrow(/already scheduled/i);
    expect(() => withScheduledProvider(wrapped, createProviderCallScheduler(3))).toThrow(
      /already scheduled/i,
    );
    expect(() => withScheduledProvider(new FakeProvider(), scheduler)).not.toThrow();
  });

  it("validates the concurrency and never logs prompts or errors", async () => {
    for (const maxConcurrent of [0, -1, 1.5, Number.NaN]) {
      expect(() => createProviderCallScheduler(maxConcurrent)).toThrow(RangeError);
    }
    const consoleSpies = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    const storageSpies = [
      vi.spyOn(Storage.prototype, "getItem"),
      vi.spyOn(Storage.prototype, "setItem"),
      vi.spyOn(Storage.prototype, "removeItem"),
      vi.spyOn(Storage.prototype, "clear"),
    ];
    const provider = {
      name: "test",
      async complete(request: TestRequest): Promise<string> {
        if (request.prompt.includes("CONFIDENTIAL")) throw new Error("provider refused");
        return "ok";
      },
    };
    const wrapped = withScheduledProvider(provider, createProviderCallScheduler(1));
    await expect(wrapped.complete({ prompt: "CONFIDENTIAL" })).rejects.toThrow("provider refused");
    await expect(wrapped.complete({ prompt: "CONFIDENTIAL PROMPT TEXT" })).rejects.toThrow(
      /provider refused/,
    );
    consoleSpies.forEach((spy) => expect(spy.mock.calls).toEqual([]));
    storageSpies.forEach((spy) => expect(spy.mock.calls).toEqual([]));
  });
});

describe("queued time is not provider time", () => {
  it("starts a call's timer only when its permit is granted", async () => {
    const gate = deferred<string>();
    const provider = { name: "test", complete: (_request: TestRequest) => gate.promise };
    const wrapped = withScheduledProvider(provider, createProviderCallScheduler(1));
    const start = vi.fn();
    const queued: TestRequest & { onStart?: () => void } = { prompt: "second" };

    void wrapped.complete({ prompt: "first" });
    startWithProviderCall(wrapped, queued, start);
    void wrapped.complete(queued);
    await flush();
    expect(start).not.toHaveBeenCalled();

    gate.resolve("done");
    await flush();
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("starts at once for a provider with no queue", () => {
    const start = vi.fn();
    startWithProviderCall({}, { prompt: "p" } as TestRequest, start);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("does not time out a tone call while it waits behind another", async () => {
    vi.useFakeTimers();
    try {
      const provider: LlmProvider = {
        name: "test",
        complete: () =>
          new Promise((resolve) => setTimeout(() => resolve({ text: "ok", model: "m" }), 80)),
      };
      const options = {
        provider: withScheduledProvider(provider, createProviderCallScheduler(1)),
        stageTimeoutMs: 100,
        maxRetries: 0,
      };
      const request = { prompt: "p", systemPrompt: "s", maxTokens: 10 };
      const both = Promise.all([callToneModel(options, request), callToneModel(options, request)]);
      await vi.advanceTimersByTimeAsync(200);
      await expect(both).resolves.toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
