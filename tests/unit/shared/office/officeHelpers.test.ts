/**
 * `toWordRangeBounds` — the end-exclusive → `Range.set` inclusive translation.
 *
 * The defect it pins: a finding or change range is half-open `[start, end)`, but
 * `Range.set` reads `end` as the last character's position, so passing the
 * exclusive end selected one character too many (a finding on `"` highlighted
 * `"a`).
 */

import { describe, expect, it, vi } from "vitest";
import {
  context,
  ensureOfficeReady,
  isOfficeReady,
  runInWord,
  toWordRangeBounds,
} from "../../../../src/shared/office/officeHelpers";

describe("toWordRangeBounds", () => {
  it("makes a single-character span inclusive of that one character", () => {
    expect(toWordRangeBounds(10, 11)).toEqual({ start: 10, end: 10 });
  });

  it("shrinks a multi-character span's end by one", () => {
    expect(toWordRangeBounds(5, 15)).toEqual({ start: 5, end: 14 });
  });

  it("leaves a collapsed range (an insertion point) unchanged", () => {
    expect(toWordRangeBounds(7, 7)).toEqual({ start: 7, end: 7 });
  });
});

describe("runInWord", () => {
  it("uses Word.run when the Word global exposes it", async () => {
    const previousWord = (globalThis as { Word?: unknown }).Word;
    const wordRun = vi.fn(async (func: (context: Office.Context) => Promise<string>) =>
      func({ marker: "word-context" } as unknown as Office.Context),
    );
    (globalThis as { Word?: unknown }).Word = { run: wordRun };
    try {
      await expect(
        runInWord(async (ctx) => (ctx as unknown as { marker: string }).marker),
      ).resolves.toBe("word-context");
      expect(wordRun).toHaveBeenCalledTimes(1);
    } finally {
      (globalThis as { Word?: unknown }).Word = previousWord;
    }
  });

  it("throws when Word.run is absent even if an Office.run function is injected", async () => {
    const previousWord = (globalThis as { Word?: unknown }).Word;
    const previousOffice = (globalThis as { Office?: unknown }).Office;
    const injectedOfficeRun = vi.fn(async () => "should-not-run");
    (globalThis as { Word?: unknown }).Word = undefined;
    (globalThis as { Office?: unknown }).Office = {
      run: injectedOfficeRun,
      roamingSettings: { get: vi.fn(), set: vi.fn() },
    };
    try {
      await expect(runInWord(async () => "never")).rejects.toThrow("Word.run is not available");
      expect(injectedOfficeRun).not.toHaveBeenCalled();
    } finally {
      (globalThis as { Word?: unknown }).Word = previousWord;
      (globalThis as { Office?: unknown }).Office = previousOffice;
    }
  });

  it("throws the Office readiness error when Office is absent", async () => {
    const previousOffice = (globalThis as { Office?: unknown }).Office;
    (globalThis as { Office?: unknown }).Office = undefined;
    try {
      expect(isOfficeReady()).toBe(false);
      expect(() => ensureOfficeReady()).toThrow("Office.js runtime is not available");
      await expect(runInWord(async () => "never")).rejects.toThrow(
        "Office.js runtime is not available",
      );
    } finally {
      (globalThis as { Office?: unknown }).Office = previousOffice;
    }
  });

  it("reads Office.Context via the context helper", () => {
    const previousOffice = (globalThis as { Office?: unknown }).Office;
    const officeContext = { host: { name: "Word", version: "16.0" } };
    (globalThis as { Office?: unknown }).Office = { Context: officeContext };
    try {
      expect(isOfficeReady()).toBe(true);
      expect(context()).toBe(officeContext);
    } finally {
      (globalThis as { Office?: unknown }).Office = previousOffice;
    }
  });
});
