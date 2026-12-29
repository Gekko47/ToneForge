import { afterEach, vi } from "vitest";
import { createWordHost, type WordHost } from "./helpers/wordHost";

/**
 * Backing store for the `roamingSettings` mock.
 *
 * Hoisted to module scope and cleared after every test, because the mock now
 * round-trips for real. While `get` returned undefined the store read as
 * permanently empty, which hid the leak; a working mock persists like the real
 * one does, so a value saved by one test is otherwise visible to the next.
 */
const roamingStore = new Map<string, unknown>();

/*
 * Shared default host.
 *
 * The Word request context is a strict `OfficeMockObject` (via the shared helper):
 * a client property read before `load(...)` + `sync()` returns the mock's
 * load/sync error sentinel instead of a fabricated value, and `Word.run` is the
 * only run entry point. The Office global keeps the non-run members the add-in
 * reads (roamingSettings round-trip, enums, AsyncResultStatus) and does not
 * expose `run`.
 */
function createDefaultHost(): WordHost {
  /*
   * A working `roamingSettings` round-trip, not a pair of no-op spies.
   *
   * `loadState` prefers `roamingSettings` over `localStorage` whenever an Office
   * runtime is present, and this host makes one present. With `get` returning
   * undefined the store would read as permanently empty while every write landed
   * in `localStorage`.
   */
  const roamingSettings = {
    get: vi.fn((key: string) => roamingStore.get(key)),
    set: vi.fn((key: string, value: unknown) => {
      roamingStore.set(key, value);
    }),
    remove: vi.fn((key: string) => {
      roamingStore.delete(key);
    }),
    saveAsync: vi.fn((cb?: (result: unknown) => void) => {
      if (cb) cb(undefined);
    }),
  };
  return createWordHost({ office: { roamingSettings } });
}

function installDefaultHost(): void {
  const host = createDefaultHost();
  (globalThis as { Office?: unknown }).Office = host.Office;
  (globalThis as { Word?: unknown }).Word = host.Word;
}

installDefaultHost();

// Keep storage access away from Node's experimental global getter. In Vitest's
// jsdom environment, `window` is an alias for the worker global and its
// `localStorage` property can still be Node's getter. The real jsdom window is
// available through `globalThis.jsdom`, so prefer that object when present.
function getJSDOMStorage(): Storage | null {
  const jsdomWindow = (globalThis as { jsdom?: { window?: Window } }).jsdom?.window;
  try {
    return jsdomWindow?.localStorage ?? null;
  } catch {
    return null;
  }
}

function getBrowserStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function exposeStorage(storage: Storage): void {
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      writable: true,
      value: storage,
    });
  } catch {
    // Some hosts expose a non-configurable storage property; continue with
    // the safe window reference when available.
  }

  if (typeof window !== "undefined" && window !== globalThis) {
    try {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        writable: true,
        value: storage,
      });
    } catch {
      // The host storage remains usable even if it cannot be replaced.
    }
  }
}

function installLocalStoragePolyfill(): Storage {
  const store = new Map<string, string>();
  const polyfill: Storage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length(): number {
      return store.size;
    },
  };
  exposeStorage(polyfill);
  return polyfill;
}

const jsdomStorage = getJSDOMStorage();
const browserStorage = jsdomStorage ?? getBrowserStorage();
if (browserStorage) {
  exposeStorage(browserStorage);
}
const activeStorage: Storage = browserStorage ?? installLocalStoragePolyfill();

// Mock fetch for LLM tests. Unmatched URLs reject instead of silently reaching the
// network, so a test that forgets a local fetch double fails loudly. Tests that
// genuinely need the real fetch opt in by setting `__toneforgeAllowRealFetch` on
// globalThis; the flag is cleared after every test.
type RealFetchOptIn = { __toneforgeAllowRealFetch?: boolean };
const { fetch: originalFetch } = globalThis;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = typeof input === "string" ? input : input.toString();
  if (url.includes("/chat/completions")) {
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: '{"tone":"neutral","voice":"third-person"}' } }],
        model: "gpt-4o-mock",
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }
  if ((globalThis as RealFetchOptIn).__toneforgeAllowRealFetch === true) {
    return originalFetch(input, init);
  }
  throw new Error(`Unexpected network request in tests: ${url}`);
}) as typeof fetch;

// Most tests run in Node, where there is no page to stub or to unmount.
const dom = typeof document === "undefined" ? null : await import("./setupDom");

afterEach(async () => {
  dom?.resetPage();
  // The `roamingSettings` mock persists for real, so a value one test saves is
  // visible to the next unless the store is reset. `loadState` prefers
  // roamingSettings over localStorage, so this is the leak a test sees even when
  // it clears `localStorage` in its own `beforeEach`.
  roamingStore.clear();
  // ToneForge state also lives in `localStorage`; clear only ToneForge-owned keys
  // so saved state or theme preference cannot leak into the next test.
  const storageKeys = Array.from({ length: activeStorage.length }, (_, index) =>
    activeStorage.key(index),
  );
  for (const key of storageKeys) {
    if (key?.startsWith("ToneForge.")) activeStorage.removeItem(key);
  }
  // Restore the strict default host (fresh so loaded state cannot leak) and
  // clear the real-fetch opt-in.
  installDefaultHost();
  delete (globalThis as RealFetchOptIn).__toneforgeAllowRealFetch;
  await dom?.drainReact();
});
