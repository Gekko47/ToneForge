/** The part of the test setup that needs a page. `setup.ts` loads it only under jsdom. */
import { configure } from "@testing-library/dom";
import { cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

// Raise the async-query timeout from the 1000ms default to 20s. Under parallel
// load, a findByRole call can take seconds to resolve when the
// event loop is saturated — the default timeout is far too tight and causes
// intermittent "Unable to find" failures that pass in isolation. This is the
// single global setting; per-test timeouts are unnecessary. A dialog button that
// is never found is not slowness: see the layout stubs below.
configure({ asyncUtilTimeout: 20_000 });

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

// jsdom has no layout: `document.body` measures 0x0 and every `offsetParent` is
// null. Tabster reads that as nothing on the page being visible, so a Fluent
// dialog finds no button to focus and focuses its own surface, and 250 ms later
// Tabster sets `aria-hidden` on the dialog. A role query that had not looked by
// then never found the dialog's buttons, however long it waited. These two
// answers are what a rendered pane gives; hidden elements still have no parent.
if (typeof HTMLElement !== "undefined") {
  HTMLBodyElement.prototype.getBoundingClientRect = () =>
    ({ x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 600, width: 320, height: 600 }) as DOMRect;
  Object.defineProperty(HTMLElement.prototype, "offsetParent", {
    configurable: true,
    get(this: HTMLElement): Element | null {
      const hidden = this.closest('[hidden], [style*="display: none"]') !== null;
      return hidden ? null : this.parentElement;
    },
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

/**
 * Ensure a clean document body between tests, even when a test file does not call
 * cleanup() itself.
 */
export function resetPage(): void {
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
  document.body.innerHTML = "";
}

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
export async function drainReact(): Promise<void> {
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
  await new Promise<void>((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      channel.port2.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
}
