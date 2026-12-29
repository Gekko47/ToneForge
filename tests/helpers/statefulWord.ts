/**
 * Word doubles whose `Range.text` follows the bounds `Range.set` was given.
 *
 * A double that serves static text cannot tell a correct selection from one a
 * character short, which is how "color" -> "colourr" passed every test. Which way
 * a real host reads `end` is not established (ADR-0174), so both readings are
 * modelled. Neither is evidence about real Word.
 */

import { vi } from "vitest";

/**
 * Under `inclusive`, equal bounds cover one character, so a one-character target
 * can be selected. ADR-0156 assumed Word reads them as an insertion point; the
 * two cannot both be modelled, and neither is established.
 *
 * `never` serves text matching no planned span, whatever the bounds.
 */
export type EndConvention = "exclusive" | "inclusive" | "never";

export interface Bounds {
  start?: number;
  end?: number;
}

/** The [from, to) span of `text` a host with this convention selects. */
function span(bounds: Bounds, length: number, convention: EndConvention): [number, number] {
  const start = bounds.start ?? 0;
  const end = bounds.end ?? length;
  if (convention !== "inclusive" || (bounds.start === undefined && bounds.end === undefined)) {
    return [start, end];
  }
  return [start, Math.min(length, end + 1)];
}

export function textForBounds(text: string, bounds: Bounds, convention: EndConvention): string {
  if (convention === "never") return "\u0000unmatched";
  return text.slice(...span(bounds, text.length, convention));
}

/** Make an existing range mock serve `text` from the last bounds its `set` received. */
export function serveRangeText<T extends { set: ReturnType<typeof vi.fn> }>(
  range: T,
  body: () => string,
  convention: EndConvention = "inclusive",
): T {
  Object.defineProperty(range, "text", {
    configurable: true,
    enumerable: true,
    get: () => textForBounds(body(), (range.set.mock.lastCall?.[0] ?? {}) as Bounds, convention),
    set: () => {},
  });
  return range;
}

/**
 * A body that really replaces text. Every `getRange` returns a fresh range, as
 * Word does, so a resolver cannot pass by reusing one proxy.
 */
export function createStatefulWord(initial: string, convention: EndConvention) {
  const state = { text: initial };
  const insertText = vi.fn();
  const insertOoxml = vi.fn();
  const select = vi.fn<(selected: string) => void>();
  const makeRange = () => {
    let bounds: Bounds = {};
    let textLoaded = false;
    const range = {
      get text() {
        // As in Word, `text` is readable only once it has been asked for.
        if (!textLoaded) throw new Error("The property 'text' is not available");
        return textForBounds(state.text, bounds, convention);
      },
      set: vi.fn((next: Bounds) => {
        bounds = next;
        return range;
      }),
      load: (properties: string | string[]) => {
        textLoaded = [properties].flat().includes("text");
      },
      select: () => select(textForBounds(state.text, bounds, convention)),
      insertText: (value: string) => {
        insertText(value);
        const [from, to] = span(bounds, state.text.length, convention);
        state.text = state.text.slice(0, from) + value + state.text.slice(to);
      },
      /*
       * Measured in Word 16.0.20625: an OOXML replacement whose inserted run is
       * empty does not leave nothing behind, it leaves one inserted space.
       */
      insertOoxml: (markup: string, location?: string) => {
        insertOoxml(markup, location);
        const run = /<w:t[^>]*>([^<]*)<\/w:t>/.exec(markup)?.[1] ?? "";
        const [from, to] = span(bounds, state.text.length, convention);
        state.text = state.text.slice(0, from) + (run || " ") + state.text.slice(to);
      },
      font: { set: vi.fn(), reset: vi.fn() },
    };
    return range;
  };
  const body = {
    get text() {
      return state.text;
    },
    // `text` stays live here: only the range's own load contract is under test.
    load: (_properties: string | string[]) => undefined,
    getRange: vi.fn(makeRange),
    paragraphs: { load: (_properties: string) => undefined, items: [] },
    getTrackedChanges: vi.fn(() => ({ load: (_properties: string) => undefined, items: [] })),
  };
  const context = {
    document: { body },
    sync: vi.fn(),
  };
  const install = (): void => {
    const globals = globalThis as { Word?: unknown };
    globals.Word = {
      run: <T>(func: (ctx: unknown) => Promise<T>): Promise<T> => func(context),
      InsertLocation: { replace: "Replace" },
    };
  };
  return { state, context, body, insertText, insertOoxml, select, install };
}
