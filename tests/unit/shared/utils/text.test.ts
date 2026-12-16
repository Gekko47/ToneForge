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
  alignRawToReviewed,
  alignReviewedToRaw,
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

describe("alignRawToReviewed", () => {
  it("maps a raw offset past a deleted run back into the reviewed view", () => {
    // Raw "abXXcd" with [2, 4) deleted: reviewed offset 4 ('c' end) is raw 4.
    expect(alignRawToReviewed("abcd", "abXXcd", 4)).toBe(2);
  });

  it("walks UTF-16 code units so an astral character does not drift the offset", () => {
    // "😀ab" is 4 UTF-16 units: raw offset 2 is the start of "a" (reviewed 0),
    // and the raw end offset 4 is the reviewed end 2.
    expect(alignRawToReviewed("ab", "😀ab", 2)).toBe(0);
    expect(alignRawToReviewed("ab", "😀ab", 4)).toBe(2);
  });

  it("returns -1 when the raw offset is past the raw text", () => {
    expect(alignRawToReviewed("abc", "abc", 4)).toBe(-1);
  });

  it("returns 0 for an empty reviewed text", () => {
    expect(alignRawToReviewed("", "anything", 0)).toBe(0);
  });
});

describe("alignReviewedToRaw", () => {
  it("is the identity when the views are identical", () => {
    expect(alignReviewedToRaw("hello world", "hello world", 6)).toBe(6);
  });

  it("maps the offset past a deleted run in the raw view", () => {
    // Raw "abXXcd" with [2, 4) deleted: reviewed offset 2 ('c') sits at raw 4.
    expect(alignReviewedToRaw("abcd", "abXXcd", 2)).toBe(4);
  });

  it("skips every deleted character before the offset", () => {
    // Raw "abXXXYYYcd" with [2, 8) deleted: reviewed offset 2 ('c') sits at raw 8.
    expect(alignReviewedToRaw("abcd", "abXXXYYYcd", 2)).toBe(8);
  });

  it("handles a deletion at the very start", () => {
    // Raw "ZZZabc" with [0, 3) deleted: reviewed offset 0 ('a') sits at raw 3.
    expect(alignReviewedToRaw("abc", "ZZZabc", 0)).toBe(3);
  });

  it("handles a deletion at the very end", () => {
    // Raw "abcZZZ" with [3, 6) deleted: reviewed offset 2 ('c') sits at raw 2.
    expect(alignReviewedToRaw("abc", "abcZZZ", 2)).toBe(2);
  });

  it("returns 0 for offset 0 when both views start with the same character", () => {
    expect(alignReviewedToRaw("abc", "abc", 0)).toBe(0);
  });

  it("returns the raw length for an offset at the end of the reviewed text", () => {
    expect(alignReviewedToRaw("abc", "abZZc", 3)).toBe(5);
  });

  it("returns -1 when the offset is past the reviewed text", () => {
    expect(alignReviewedToRaw("abc", "abc", 4)).toBe(-1);
  });

  it("returns -1 for a negative offset", () => {
    expect(alignReviewedToRaw("abc", "abc", -1)).toBe(-1);
  });

  it("returns 0 for an empty reviewed text", () => {
    expect(alignReviewedToRaw("", "anything", 0)).toBe(0);
  });

  it("returns -1 when the reviewed text is absent from the raw view", () => {
    // The accept-all view is not a subsequence of the raw view.
    expect(alignReviewedToRaw("xyz", "abc", 0)).toBe(-1);
  });

  it("maps a repeated needle to the occurrence the offset actually named", () => {
    // The regression: after ToneForge applies a quote correction as an OOXML
    // insertion, the raw view holds both the stale straight quote and the new
    // curly one, while the accept-all view drops the stale one. The finding's
    // offset names the LAST quote; without alignment the search starts too early
    // and relocates onto the earlier live quote, so the intended one is never
    // reached and is re-identified on the next run.
    const raw = '"DELETED"xy"';
    const reviewed = '"' + raw.slice(8);
    const reviewedOffset = reviewed.lastIndexOf('"');
    expect(reviewedOffset).toBe(4);
    // Unreconciled, the search from reviewed 4 takes the earlier quote at raw 8.
    expect(locateInRawView(raw, '"', reviewedOffset, [])).toBe(8);
    // Aligned, it begins at the quote the finding named (raw 11).
    const rawOffset = alignReviewedToRaw(reviewed, raw, reviewedOffset);
    expect(rawOffset).toBe(11);
    expect(locateInRawView(raw, '"', rawOffset, [])).toBe(11);
  });

  it("walks UTF-16 code units so an astral character does not drift the offset", () => {
    // Raw "😀ab" is 4 UTF-16 units; the reviewed end offset 2 is raw 4, not 3.
    expect(alignReviewedToRaw("ab", "😀ab", 2)).toBe(4);
    // Shared astral prefix: reviewed UTF-16 offset 3 ('b') is raw offset 3.
    expect(alignReviewedToRaw("😀ab", "😀ab", 3)).toBe(3);
  });
});
