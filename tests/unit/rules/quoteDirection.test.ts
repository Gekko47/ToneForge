/**
 * Which curly glyph a straight quote becomes is read from where it stands, so a
 * pair that is already half fixed, or an unpaired mark, cannot flip the others.
 */

import { describe, expect, it } from "vitest";
import { findTypographyIssues } from "../../../src/rules/typography";
import { TypographyRulesSchema } from "../../../src/core/domain/StyleProfile";

const RULES = TypographyRulesSchema.parse({ doubleQuotes: "curly", singleQuotes: "curly" });

/** The glyphs offered for the straight quotes, in document order. */
function glyphs(text: string): string {
  return findTypographyIssues({ text, rules: RULES })
    .filter((finding) => /Quotes$/.test(finding.category))
    .sort((a, b) => a.range.start - b.range.start)
    .map((finding) => finding.expected)
    .join("");
}

describe("the direction of a curly quote", () => {
  it.each([
    ["a single pair with its opening mark fixed", "\u2018draft' here", "\u2019"],
    ["a single pair with its closing mark fixed", "'draft\u2019 here", "\u2018"],
    ["a double pair with its opening mark fixed", '\u201cdraft" here', "\u201d"],
    ["a double pair with its closing mark fixed", '"draft\u201d here', "\u201c"],
    ["a possessive", "the dogs' bones", "\u2019"],
    ["an unpaired mark in an earlier paragraph", 'say "this\r\n"yes" now', "\u201c\u201c\u201d"],
    ["nested quotes", "\"'Hi'\"", "\u201c\u2018\u2019\u201d"],
    ["a measurement before a pair", '5\'9" and "hello"', "\u201c\u201d"],
    ["a bracket and a dash", '("yes") \u2014"no."', "\u201c\u201d\u201c\u201d"],
    ["speech cut off by a dash", '"I was\u2014" she said', "\u201c\u201d"],
    ["marks with space both sides", 'a " b " c', "\u201c\u201d"],
    ["a spaced mark after an opening curly one", '\u201c a " b', "\u201d"],
    ["spaced marks in two paragraphs", 'a " b\r\nc " d', "\u201c\u201c"],
  ])("handles %s", (_name, text, expected) => {
    expect(glyphs(text)).toBe(expected);
  });
});
