import { describe, it, expect } from "vitest";
import {
  splitSentences,
  splitParagraphs,
  countWords,
  countSubstring,
  mean,
  stdDev,
  normalizeLineEndings,
  stripParagraphMark,
  monthNumber,
  locateInRawView,
  reviewedToRawOffset,
} from "../../../../src/shared/utils/index";

describe("splitSentences", () => {
  it("splits on sentence boundaries", () => {
    expect(splitSentences("Hello world. How are you?")).toEqual(["Hello world.", "How are you?"]);
  });

  it("returns empty array for empty input", () => {
    expect(splitSentences("")).toEqual([]);
  });

  it("handles no punctuation", () => {
    expect(splitSentences("just text")).toEqual(["just text"]);
  });
});

describe("splitParagraphs", () => {
  it("splits on blank lines", () => {
    expect(splitParagraphs("para one\n\npara two")).toEqual(["para one", "para two"]);
  });

  it("trims whitespace", () => {
    expect(splitParagraphs("  para  ")).toEqual(["para"]);
  });
});

describe("countWords", () => {
  it("counts whitespace-delimited tokens", () => {
    expect(countWords("one two three")).toBe(3);
  });

  it("returns 0 for empty string", () => {
    expect(countWords("")).toBe(0);
  });
});

describe("countSubstring", () => {
  it("counts overlapping occurrences", () => {
    expect(countSubstring("aaa", "aa")).toBe(2);
  });

  it("returns 0 for empty needle", () => {
    expect(countSubstring("abc", "")).toBe(0);
  });
});

describe("mean / stdDev", () => {
  it("returns null for empty input", () => {
    expect(mean([])).toBeNull();
    expect(stdDev([])).toBeNull();
  });

  it("computes mean", () => {
    expect(mean([1, 2, 3])).toBe(2);
  });

  it("computes population stdDev", () => {
    expect(stdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2);
  });
});

describe("normalizeLineEndings", () => {
  it("converts CRLF to LF", () => {
    expect(normalizeLineEndings("a\r\nb\r\nc")).toBe("a\nb\nc");
  });

  it("converts lone CR to LF", () => {
    expect(normalizeLineEndings("a\rb")).toBe("a\nb");
  });
});

describe("stripParagraphMark", () => {
  it("removes a single trailing paragraph mark, in either host form", () => {
    expect(stripParagraphMark("hello\r")).toBe("hello");
    expect(stripParagraphMark("hello\u0007")).toBe("hello");
  });

  it("removes at most one trailing mark, preserving additional trailing breaks as content", () => {
    // Only one mark is removed; additional trailing line breaks are content.
    expect(stripParagraphMark("hello\r\n")).toBe("hello\r");
    expect(stripParagraphMark("hello\r\r")).toBe("hello\r");
  });

  it("leaves text with no trailing mark untouched", () => {
    expect(stripParagraphMark("hello")).toBe("hello");
  });

  it("does not touch a mark that is not trailing", () => {
    // Only a paragraph's own boundary is representational; an internal break is content.
    expect(stripParagraphMark("a\rb")).toBe("a\rb");
  });
});

describe("monthNumber", () => {
  it("resolves a full month name to its number", () => {
    expect(monthNumber("May")).toBe(5);
    expect(monthNumber("December")).toBe(12);
  });

  it("resolves a three-letter prefix, which is what the recogniser accepts", () => {
    expect(monthNumber("Jan")).toBe(1);
    // `Sept` is a prefix of September, so an abbreviated date still resolves.
    expect(monthNumber("Sept")).toBe(9);
  });

  it("refuses an ambiguous or too-short name rather than guessing", () => {
    expect(monthNumber("Ma")).toBeNull();
    expect(monthNumber("Foo")).toBeNull();
  });
});

describe("reviewedToRawOffset", () => {
  it("is the identity when nothing was deleted", () => {
    expect(reviewedToRawOffset(12, [])).toBe(12);
  });

  it("adds the deleted length that precedes the offset", () => {
    // Raw "abXXcd" with [2, 4) deleted: reviewed offset 2 ('c') sits at raw 4.
    expect(reviewedToRawOffset(2, [{ start: 2, end: 4 }])).toBe(4);
  });

  it("ignores a deletion that starts after the offset", () => {
    expect(reviewedToRawOffset(2, [{ start: 5, end: 7 }])).toBe(2);
  });

  it("stops at a deletion that begins after the mapped position", () => {
    // Deletions [0, 2) and [4, 6): reviewed offset 1 is after the first live
    // character, which sits at raw 2, so the mapping is raw 3. The [4, 6) run
    // is after the target and does not shift it.
    expect(
      reviewedToRawOffset(1, [
        { start: 0, end: 2 },
        { start: 4, end: 6 },
      ]),
    ).toBe(3);
  });

  it("finds the named quote rather than an earlier live one", () => {
    // Raw: " DELETED " x y " — the seven letters are marked for deletion.
    const raw = '"DELETED"xy"';
    const deleted = [{ start: 1, end: 8 }];
    // The accept-all view drops the deleted run: ""xy".
    const reviewed = '"' + raw.slice(8);
    const reviewedOffset = reviewed.lastIndexOf('"');
    expect(reviewedOffset).toBe(4);
    // Unreconciled, the search from reviewed 4 takes the earlier quote at raw 8.
    expect(locateInRawView(raw, '"', reviewedOffset, deleted)).toBe(8);
    // Reconciled, it begins at the quote the finding named (raw 11).
    const rawOffset = reviewedToRawOffset(reviewedOffset, deleted);
    expect(rawOffset).toBe(11);
    expect(locateInRawView(raw, '"', rawOffset, deleted)).toBe(11);
  });
});
