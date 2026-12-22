import { describe, expect, it } from "vitest";
import { scanSentences } from "../../../../../src/analysis/structure/sentences";
import { normalizeMaskedRanges, tokenise } from "../../../../../src/analysis/tone/measure/tokenise";

describe("tokenise", () => {
  it("returns no tokens for empty or punctuation-only text", () => {
    expect(tokenise("", scanSentences(""))).toEqual([]);
    expect(tokenise(" -- ... ", scanSentences(" -- ... "))).toEqual([]);
  });

  it("produces lower-case tokens with exact offsets and sentence indexes", () => {
    const text = "The quick, brown fox.";
    const tokens = tokenise(text, scanSentences(text));
    expect(tokens.map((token) => token.text)).toEqual(["The", "quick", "brown", "fox"]);
    expect(tokens.map((token) => token.lower)).toEqual(["the", "quick", "brown", "fox"]);
    expect(tokens.map((token) => token.sentenceIndex)).toEqual([0, 0, 0, 0]);
    tokens.forEach((token) => {
      expect(text.slice(token.start, token.end)).toBe(token.text);
    });
  });

  it("keeps contractions, compounds and decimals intact", () => {
    const text = "We don't re-read 3.5 notes.";
    const tokens = tokenise(text, scanSentences(text));
    expect(tokens.map((token) => token.lower)).toEqual(["we", "don't", "re-read", "3.5", "notes"]);
    const curly = tokenise("We don\u2019t agree.", scanSentences("We don\u2019t agree."));
    expect(curly.map((token) => token.lower)).toEqual(["we", "don't", "agree"]);
  });

  it("skips masked ranges so quotation text is never measured", () => {
    const text = 'The record states "we clearly must not" in full.';
    const start = text.indexOf('"');
    const end = text.lastIndexOf('"') + 1;
    const tokens = tokenise(text, scanSentences(text), [{ start, end }]);
    expect(tokens.map((token) => token.lower)).toEqual(["the", "record", "states", "in", "full"]);
  });

  it("uses sentence indexes from the shared sentence spans", () => {
    const text = "First one. Second two. Third three.";
    const tokens = tokenise(text, scanSentences(text));
    expect(tokens.map((token) => token.sentenceIndex)).toEqual([0, 0, 1, 1, 2, 2]);
    const withoutSpans = tokenise(text, []);
    expect(withoutSpans.every((token) => token.sentenceIndex === -1)).toBe(true);
  });

  it("normalises masked ranges by clamping, dropping empties and sorting", () => {
    const normalized = normalizeMaskedRanges("abcdef", [
      { start: 4, end: 99 },
      { start: 2, end: 2 },
      { start: -5, end: 1 },
    ]);
    expect(normalized).toEqual([
      { start: 0, end: 1 },
      { start: 4, end: 6 },
    ]);
  });
});
