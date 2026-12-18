import { afterEach, describe, expect, it } from "vitest";
import { resolveBreakEnums } from "../../../src/word/breakEnums";

const LIVE_WORD = {
  BreakType: {
    next: 0,
    line: 1,
    page: 2,
    sectionNext: 3,
    sectionContinuous: 4,
    sectionEven: 5,
    sectionOdd: 6,
  },
  InsertLocation: { before: 0, after: 1, start: 2, end: 3, replace: 4 },
};

const LEGACY_WORD = {
  BreakType: { NextParagraph: 10, LineBreak: 11, PageBreak: 12 },
  InsertLocation: { Before: 20, After: 21, Start: 22, End: 23, Replace: 24 },
};

describe("resolveBreakEnums", () => {
  const originalOffice = (globalThis as { Office?: unknown }).Office;
  const originalWord = (globalThis as { Word?: unknown }).Word;

  afterEach(() => {
    (globalThis as { Office?: unknown }).Office = originalOffice;
    (globalThis as { Word?: unknown }).Word = originalWord;
  });

  it("resolves the live lowercase Word enum shape to defined values", () => {
    const result = resolveBreakEnums({ word: LIVE_WORD });

    expect(result).toEqual({
      ok: true,
      enums: {
        breakTypes: { nextParagraph: 0, line: 1, page: 2 },
        insertLocation: { after: 1 },
      },
    });
  });

  it("resolves the PascalCase legacy/test-double shape", () => {
    const result = resolveBreakEnums({ word: LEGACY_WORD });

    expect(result).toEqual({
      ok: true,
      enums: {
        breakTypes: { nextParagraph: 10, line: 11, page: 12 },
        insertLocation: { after: 21 },
      },
    });
  });

  it("keeps zero-valued members as defined values rather than treating them as missing", () => {
    const result = resolveBreakEnums({
      word: {
        BreakType: { next: 0, line: 0, page: 0 },
        InsertLocation: { after: 0 },
      },
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.enums.breakTypes.nextParagraph).toBe(0);
      expect(result.enums.breakTypes.line).toBe(0);
      expect(result.enums.breakTypes.page).toBe(0);
      expect(result.enums.insertLocation.after).toBe(0);
    }
  });

  it("falls back from the Word global to the Office enum values per member", () => {
    const result = resolveBreakEnums({
      word: { BreakType: { next: 0, line: 1, page: 2 } },
      office: { InsertLocation: { After: 7 } },
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.enums.breakTypes).toEqual({ nextParagraph: 0, line: 1, page: 2 });
      expect(result.enums.insertLocation.after).toBe(7);
    }
  });

  it("refuses partial enums that expose only unrelated union members", () => {
    const result = resolveBreakEnums({
      word: {
        BreakType: { sectionNext: 3, sectionContinuous: 4, sectionEven: 5, sectionOdd: 6 },
        InsertLocation: { replace: 4 },
      },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.missing).toEqual([
        "BreakType.next/NextParagraph",
        "BreakType.line/LineBreak",
        "BreakType.page/PageBreak",
        "InsertLocation.after/After",
      ]);
      expect(result.reason).toContain("missing required enum member(s)");
    }
  });

  it("names a single missing required member instead of returning a partial enum object", () => {
    const result = resolveBreakEnums({
      word: {
        BreakType: { next: 0, page: 2 },
        InsertLocation: { after: 1 },
      },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.missing).toEqual(["BreakType.line/LineBreak"]);
    }
  });

  it("treats undefined and null member values as missing", () => {
    const result = resolveBreakEnums({
      word: {
        BreakType: { next: undefined, line: 1, page: null },
        InsertLocation: { after: 1 },
      },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.missing).toEqual(["BreakType.next/NextParagraph", "BreakType.page/PageBreak"]);
    }
  });

  it("refuses when neither Word nor Office exposes enum objects", () => {
    const result = resolveBreakEnums({ word: undefined, office: { BreakType: 42 } });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.missing).toHaveLength(4);
    }
  });

  it("reads the live Word globals when no sources are supplied", () => {
    (globalThis as { Word?: unknown }).Word = LIVE_WORD;
    (globalThis as { Office?: unknown }).Office = {};

    const result = resolveBreakEnums();

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.enums.breakTypes).toEqual({ nextParagraph: 0, line: 1, page: 2 });
      expect(result.enums.insertLocation.after).toBe(1);
    }
  });
});
