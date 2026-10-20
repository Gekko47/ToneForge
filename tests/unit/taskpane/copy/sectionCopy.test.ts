import { describe, expect, it } from "vitest";
import {
  MAX_HINT_WORDS,
  MAX_PILL_WORDS,
  MAX_REFUSAL_WORDS,
  MAX_THESIS_WORDS,
  SECTION_COPY,
  sentenceCount,
  wordCount,
} from "../../../../src/taskpane/copy/sectionCopy";

/**
 * The budget is the point of the registry.
 *
 * Section prose grew to five sentences because nothing measured it. These
 * assertions are what make "shorter" a property of the tree rather than a
 * one-off edit: a new thesis over budget, or two sentences wearing one key, fails
 * here rather than in a review six months later.
 */
describe("section copy", () => {
  const entries = Object.entries(SECTION_COPY);

  it("holds every thesis within the word budget", () => {
    const over = entries
      .filter(([, copy]) => wordCount(copy.thesis) > MAX_THESIS_WORDS)
      .map(([id, copy]) => `${id} (${wordCount(copy.thesis)}): ${copy.thesis}`);
    expect(over).toEqual([]);
  });

  it("keeps every thesis to one sentence", () => {
    const multi = entries
      .filter(([, copy]) => sentenceCount(copy.thesis) !== 1)
      .map(([id, copy]) => `${id} (${sentenceCount(copy.thesis)}): ${copy.thesis}`);
    expect(multi).toEqual([]);
  });

  it("states something, rather than reserving a key", () => {
    const empty = entries.filter(([, copy]) => copy.thesis.trim() === "").map(([id]) => id);
    expect(empty).toEqual([]);
  });

  it("keeps the budgets ordered, so a looser limit cannot hide a longer one", () => {
    expect(MAX_PILL_WORDS).toBeLessThan(MAX_THESIS_WORDS);
    expect(MAX_THESIS_WORDS).toBeLessThanOrEqual(MAX_HINT_WORDS);
    expect(MAX_HINT_WORDS).toBeLessThan(MAX_REFUSAL_WORDS);
  });

  it("is keyed page.section, so a surface can be found without opening a component", () => {
    const malformed = entries
      .filter(([id]) => !/^[a-z][a-zA-Z]*\.[a-z][a-zA-Z]*$/.test(id))
      .map(([id]) => id);
    expect(malformed).toEqual([]);
  });
});

describe("wordCount and sentenceCount", () => {
  it("counts a hyphenated compound once, as a reader hears it", () => {
    expect(wordCount("auto-fix off still reports")).toBe(4);
  });

  it("does not split on a decimal point or an abbreviation", () => {
    expect(sentenceCount("Use 1.5 lines, e.g. the house default.")).toBe(1);
  });

  it("counts a real sentence end", () => {
    expect(sentenceCount("One sentence. Another one.")).toBe(2);
  });

  it("does not count the same sentence twice for a trailing stop", () => {
    expect(sentenceCount("Check what ToneForge may change.")).toBe(1);
  });
});
