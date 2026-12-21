import { describe, expect, it, vi } from "vitest";
import { createSessionCache } from "../../../../src/shared/utils/sessionCache";

interface SpyLike {
  readonly mock: { readonly calls: readonly unknown[][] };
}

function memorySpies(): readonly SpyLike[] {
  return [
    vi.spyOn(Storage.prototype, "getItem"),
    vi.spyOn(Storage.prototype, "setItem"),
    vi.spyOn(Storage.prototype, "removeItem"),
    vi.spyOn(Storage.prototype, "clear"),
    vi.spyOn(console, "log"),
    vi.spyOn(console, "info"),
    vi.spyOn(console, "warn"),
    vi.spyOn(console, "error"),
    vi.spyOn(console, "debug"),
  ];
}

describe("createSessionCache", () => {
  it("stores, reads, reports size and clears", () => {
    const cache = createSessionCache<string, number>({ maxEntries: 3 });
    expect(cache.size()).toBe(0);
    expect(cache.get("missing")).toBeUndefined();

    cache.set("a", 1);
    cache.set("b", 2);
    expect(cache.get("a")).toBe(1);
    expect(cache.get("b")).toBe(2);
    expect(cache.size()).toBe(2);

    cache.set("a", 10);
    expect(cache.get("a")).toBe(10);
    expect(cache.size()).toBe(2);

    cache.clear();
    expect(cache.size()).toBe(0);
    expect(cache.get("a")).toBeUndefined();
  });

  it("evicts the least recently used entry and keeps accessed entries", () => {
    const cache = createSessionCache<string, string>({ maxEntries: 2 });
    cache.set("a", "A");
    cache.set("b", "B");
    cache.set("c", "C");
    expect(cache.get("a")).toBeUndefined();
    expect(cache.get("b")).toBe("B");
    expect(cache.get("c")).toBe("C");

    cache.set("d", "D");
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("c")).toBe("C");
    expect(cache.get("d")).toBe("D");
  });

  it("refreshes recency on read and update", () => {
    const cache = createSessionCache<string, string>({ maxEntries: 2 });
    cache.set("a", "A");
    cache.set("b", "B");
    expect(cache.get("a")).toBe("A");
    cache.set("c", "C");
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe("A");

    cache.set("c", "C2");
    cache.set("d", "D");
    expect(cache.get("a")).toBeUndefined();
    expect(cache.get("c")).toBe("C2");
  });

  it("breaks recency ties deterministically with a frozen injected clock", () => {
    const now = vi.fn(() => 100);
    const cache = createSessionCache<string, string>({ maxEntries: 2, now });
    cache.set("a", "A");
    cache.set("b", "B");
    expect(cache.get("a")).toBe("A");
    cache.set("c", "C");
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe("A");
    expect(cache.get("c")).toBe("C");
    expect(now).toHaveBeenCalled();
  });

  it("rejects invalid maxEntries without echoing keys or values", () => {
    for (const maxEntries of [0, -1, 1.5, Number.NaN]) {
      expect(() => createSessionCache({ maxEntries })).toThrow(RangeError);
    }
    try {
      createSessionCache({ maxEntries: 0 });
      expect.unreachable("expected a RangeError");
    } catch (error: unknown) {
      expect((error as Error).message).toMatch(/maxEntries/);
      expect((error as Error).message).not.toContain("CONFIDENTIAL");
    }
  });

  it("never touches web storage or the console, including for secret text", () => {
    const spies = memorySpies();
    const cache = createSessionCache<string, string>({ maxEntries: 2 });
    cache.set("key", "CONFIDENTIAL DOCUMENT TEXT");
    expect(cache.get("key")).toBe("CONFIDENTIAL DOCUMENT TEXT");
    cache.set("other", "MORE TEXT");
    expect(cache.get("other")).toBe("MORE TEXT");
    cache.clear();
    expect(cache.size()).toBe(0);
    spies.forEach((spy) => expect(spy.mock.calls).toEqual([]));
  });
});
