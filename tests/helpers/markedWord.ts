/**
 * A Word double that counts hidden marks as Word 16.0 was measured to (ADR-0206).
 *
 * `source` is what `getReviewedText` serves when nothing is deleted. `Range.set` counts
 * every character of it, while `Range.text` and `body.text` leave the marks out: a
 * field's code and its three delimiters, a content control's edges, and an anchor.
 */

import { vi } from "vitest";

/** As strict as Word, which reads the first argument and ignores the rest. */
const load = (...asked: readonly unknown[]): void => {
  if (asked.length > 1) throw new Error("Word loads its first argument only. Pass an array.");
};

export function createMarkedWord(source: string) {
  let inCode = false;
  const shown = source.split("").map((char) => {
    if (char === "\u0013") inCode = true;
    const visible = !inCode && !"\u0013\u0014\u0015\u0001<>/".includes(char);
    if (char === "\u0014") inCode = false;
    return visible;
  });
  const textOf = (start: number, end: number): string =>
    source
      .slice(start, end)
      .split("")
      .filter((_char, index) => shown[start + index])
      .join("");
  const bodyText = textOf(0, source.length).replace(/\r$/, "");
  const makeRange = (from: number, to: number) => {
    let bounds = { start: from, end: to };
    return {
      get start() {
        return bounds.start;
      },
      get end() {
        return bounds.end;
      },
      get text() {
        return textOf(bounds.start, bounds.end);
      },
      load,
      select: vi.fn(),
      set: (next: { start: number; end: number }) => {
        bounds = next;
      },
    };
  };
  let at = 0;
  const items = source
    .split("\r")
    .slice(0, -1)
    .map((paragraph) => {
      const start = at;
      at += paragraph.length + 1;
      const end = at;
      return {
        text: textOf(start, end - 1),
        load,
        getRange: () => makeRange(start, end),
      };
    });
  const body = {
    text: bodyText,
    load,
    paragraphs: { load, items },
    getRange: () => makeRange(0, source.length),
    getReviewedText: vi.fn(() => ({ value: source, load })),
  };
  const context = {
    document: { body },
    requirements: { isSetSupported: () => true },
    sync: vi.fn(async () => undefined),
  };
  const install = (): void => {
    (globalThis as { Word?: unknown }).Word = {
      run: <T>(func: (served: unknown) => Promise<T>): Promise<T> => func(context),
      InsertLocation: { replace: "Replace" },
    };
  };
  return { body, context, bodyText, install };
}
