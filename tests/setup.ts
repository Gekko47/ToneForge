import { afterEach, vi } from "vitest";
import { configure } from "@testing-library/dom";
import { cleanup } from "@testing-library/react";
import { attachOfficeLoad } from "./fixtures/officeLoad";
import "@testing-library/jest-dom/vitest";

// Raise the async-query timeout from the 1000ms default to 20s. Under parallel
// load (279 test files), a findByRole call can take seconds to resolve when the
// event loop is saturated — the default timeout is far too tight and causes
// intermittent "Unable to find" failures that pass in isolation. Raised from 10s
// to 20s after a Fluent dialog's action button, which mounts in a portal after
// its opening animation, was not found within 10s during a coverage run and was
// found in under a second on its own. This is the single global fix; per-test
// timeouts are unnecessary.
configure({ asyncUtilTimeout: 20_000 });

/*
 * Let React's scheduler drain before the environment is torn down.
 *
 * React 19 schedules its work loop through a Node `setImmediate`. When a test file
 * ends with one still queued, the callback runs after jsdom has been destroyed and
 * reads a global that no longer exists — surfacing as an unhandled
 * `ReferenceError: window is not defined` (or `Node is not defined`) attributed to
 * whichever file happened to be running. It is intermittent because it depends on
 * timing, and it fails the run even though every test passed.
 *
 * One macrotask tick inside the environment is enough for a pending immediate to
 * run while the globals still exist. Costs one tick per test, which is nothing
 * against a suite this size.
 */
afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
});

// Register Fluent UI icons (ChevronDown, etc.) before any component renders.
// Fluent v9 icons self-register via @fluentui/react-icons; no initializeIcons needed.

/**
 * Backing store for the `roamingSettings` mock.
 *
 * Hoisted to module scope and cleared after every test, because the mock now
 * round-trips for real. While `get` returned undefined the store read as
 * permanently empty, which hid the leak; a working mock persists like the real
 * one does, so a value saved by one test is otherwise visible to the next.
 */
const roamingStore = new Map<string, unknown>();

// Provide a minimal Office global so shared/word modules can be imported in tests.
/*
 * Every `load` in this shared mock is a faithful double rather than `vi.fn()`.
 *
 * A bare spy accepts any arguments and records nothing, so a call the host would
 * **silently truncate** — `load("text", "start", "end")` against a one-argument
 * signature — is indistinguishable from a correct one here, and fails only in a
 * real Word. That is not hypothetical: it shipped, and ADR-0100 records it. The
 * double below throws on a variadic call, so the next one fails here first.
 *
 * Per-test doubles that remain bare `vi.fn()` are listed with a justification in
 * `tests/unit/architecture/variadicLoadGuard.test.ts`; that guard fails when a
 * new file adds one without the list changing.
 */
const withOfficeLoad = (target: Record<string, unknown>): Record<string, unknown> =>
  attachOfficeLoad(target, () => undefined);

const rangeDouble = (extra: Record<string, unknown>): Record<string, unknown> =>
  withOfficeLoad({ ...extra });

const insertParagraphDouble = (): Record<string, unknown> => withOfficeLoad({ format: {} });

const paragraphsDouble = (): Record<string, unknown> => withOfficeLoad({ items: [] });

const fontDouble = (extra: Record<string, unknown> = {}): Record<string, unknown> =>
  withOfficeLoad({ name: "", size: 0, color: "", ...extra });

const selectionDouble = (): Record<string, unknown> =>
  withOfficeLoad({
    text: "",
    insertText: vi.fn(),
    insertBreak: vi.fn(),
    insertParagraph: vi.fn(() => insertParagraphDouble()),
    paragraphs: paragraphsDouble(),
    font: fontDouble(),
  });

const officeMock = {
  run: <T>(func: (context: unknown) => Promise<T>): Promise<T> =>
    func({
      document: {
        body: withOfficeLoad({
          text: "",
          paragraphs: paragraphsDouble(),
          getRange: vi.fn(() =>
            rangeDouble({
              text: "",
              insertText: vi.fn(function (this: unknown) {
                return this;
              }),
              insertBreak: vi.fn(),
              insertParagraph: vi.fn(() => insertParagraphDouble()),
              paragraphs: paragraphsDouble(),
              font: fontDouble({ set: vi.fn() }),
              /*
               * Range.paragraphFormat, which is real — Word exposes it on a range,
               * and `revisionAdapter` sets paragraph formatting through one. The
               * comment is here because the *same name on a paragraph* is not real,
               * and this mock is a plausible thing to copy when building a paragraph
               * double.
               *
               * That mistake was made for real: 21ce84d added "paragraphFormat" to
               * the paragraph load plan on the assumption it was the way to reach
               * `Word.ParagraphFormat` from a paragraph, and so asked Word for a
               * property that does not exist there. The request is rejected whole,
               * which cost every other property in that group too. Do not read this
               * as evidence that a paragraph has one — see ADR-0084, and
               * `LOADABLE_PARAGRAPH_PROPERTIES` for the names a paragraph does have.
               */
              paragraphFormat: { set: vi.fn() },
              listFormat: { set: vi.fn() },
              style: "",
              set: vi.fn(function (this: unknown) {
                return this;
              }),
            }),
          ),
        }),
        selection: selectionDouble(),
        getSelection: vi.fn(() => selectionDouble()),
        styles: withOfficeLoad({ name: "", items: [] }),
      },
      host: { name: "Word", version: "16.0" },
      sync: vi.fn(),
    }),
  /*
   * A working `roamingSettings` round-trip, not a pair of no-op spies.
   *
   * `loadState` prefers `roamingSettings` over `localStorage` whenever an Office
   * runtime is present, and this mock makes one present. With `get` returning
   * undefined the store therefore read as permanently empty while every write
   * landed in `localStorage` — so a persisted value could never be read back,
   * and a test asserting "the ignore was saved" failed for a reason that had
   * nothing to do with the code under test.
   */
  roamingSettings: (() => {
    return {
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
  })(),
  InsertBreakBehavior: { Paragraph: 0, LineBreak: 1, PageBreak: 2 },
  BreakType: { NextParagraph: 0, LineBreak: 1, PageBreak: 2 },
  InsertLocation: { Before: 0, After: 1, Start: 2, End: 3 },
};

(globalThis as { Office?: unknown }).Office = officeMock;
// Captured so a test that replaces the Word global cannot leak it into the next.
const baselineWord = (globalThis as { Word?: unknown }).Word;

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

// jsdom does not implement `NodeFilter`. Fluent's Drawer uses tabster for focus
// trapping, which references it during mutation observation. Without this polyfill,
// mounting a Drawer throws "NodeFilter is not defined" and any test that opens the
// FindingDetailOverlay times out waiting for the dialog to appear.
// Define it directly on the window/global object — vi.stubGlobal would be undone
// by the `restoreMocks: true` vitest config before the test body runs.
const nodeFilterStub = {
  FILTER_ACCEPT: 1,
  FILTER_REJECT: 2,
  FILTER_SKIP: 3,
  SHOW_ALL: 0xffffffff,
  SHOW_ELEMENT: 0x1,
  SHOW_ATTRIBUTE: 0x2,
  SHOW_TEXT: 0x4,
  SHOW_CDATA_SECTION: 0x8,
  SHOW_ENTITY_REFERENCE: 0x10,
  SHOW_ENTITY: 0x20,
  SHOW_PROCESSING_INSTRUCTION: 0x40,
  SHOW_COMMENT: 0x80,
  SHOW_DOCUMENT: 0x100,
  SHOW_DOCUMENT_TYPE: 0x200,
  SHOW_DOCUMENT_FRAGMENT: 0x400,
  SHOW_NOTATION: 0x800,
} as unknown as typeof NodeFilter;
Object.defineProperty(globalThis, "NodeFilter", {
  value: nodeFilterStub,
  writable: true,
  configurable: true,
});
if (typeof window !== "undefined") {
  Object.defineProperty(window, "NodeFilter", {
    value: nodeFilterStub,
    writable: true,
    configurable: true,
  });
}

// jsdom does not implement `window.matchMedia`. The Fluent v9 provider reads it
// for the system colour-scheme and reduced-motion preferences, so every test
// that mounts the provider would otherwise throw. A minimal, non-matching double
// is enough: tests that need a specific match override it locally.
if (typeof window !== "undefined" && typeof window.matchMedia !== "function") {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

// jsdom does not implement `ResizeObserver`. Fluent v9's MessageBar observes its
// own reflow to decide whether to collapse its actions, so mounting one throws
// without this. A no-op double is enough: nothing in the suite asserts on a
// resize callback, and the observer only needs to exist and be constructible.
if (typeof globalThis.ResizeObserver !== "function") {
  globalThis.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
}

// Ensure a clean document body between tests, even when a test file does not
// call cleanup() itself. This prevents DOM rendered by an earlier file from
// leaking into later files that use global queries.
afterEach(async () => {
  /*
   * Unmount every React tree before the DOM is reset.
   *
   * React Testing Library's own auto-cleanup only registers when a test runner
   * exposes a *global* `afterEach`. This repository does not — `vitest.config.ts`
   * leaves `globals` off — so nothing ever unmounted a rendered tree, and the
   * trees outlived their test file.
   *
   * That mattered because Fluent's overlays (the finding `Drawer`, the
   * `ConfirmDialog` `Dialog`) each own a Tabster instance whose
   * `MutationObserver` is connected to the document. Wiping `document.body`
   * below mutated the DOM *under a live observer*, which queued a microtask
   * that ran after jsdom had already destroyed its globals. Tabster's
   * `MutationEvent.processNode` then read the missing `NodeFilter` global and
   * threw an unhandled `ReferenceError` — a failure attributed to whichever
   * test file happened to be running, long after that file's assertions
   * passed. It surfaced as `ReferenceError: NodeFilter is not defined` from
   * `tabster/src/MutationEvent.ts` and failed the `coverage` stage of the
   * verification graph.
   *
   * Unmounting first disposes those Tabster instances, so the observer is
   * disconnected before the DOM is reset and no callback outlives the
   * environment. `cleanup` is idempotent, so the suites that already call it
   * themselves are unaffected.
   */
  cleanup();
  if (typeof document !== "undefined" && document.body) {
    document.body.innerHTML = "";
  }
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
  // Restore the baseline host globals and clear the real-fetch opt-in.
  (globalThis as { Office?: unknown }).Office = officeMock;
  (globalThis as { Word?: unknown }).Word = baselineWord;
  delete (globalThis as RealFetchOptIn).__toneforgeAllowRealFetch;
  /*
   * Let React 19's queued work finish before the environment is torn down.
   *
   * The scheduler delivers its work over a `MessageChannel`, and a callback queued
   * by the test that just finished can run *after* jsdom tears its globals down
   * (`Node`, `NodeFilter`, `window`), surfacing as an unhandled `ReferenceError`
   * that fails an otherwise green coverage run — intermittently, under load. This
   * is not a correctness fix: it drains the queue while the globals still exist.
   * A plain `setTimeout` does not cover it, because a `MessageChannel` task is a
   * different queue; a channel round-trip does.
   */
  await new Promise((resolve) => setTimeout(resolve, 0));
  if (typeof MessageChannel !== "function") return;
  await new Promise<void>((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      channel.port2.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });
});
