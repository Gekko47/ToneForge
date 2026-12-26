/**
 * Whether the quote mark at a position opens or closes, read from where it
 * stands. Alternating over the straight marks left in a document turns a half
 * fixed pair, or one unpaired mark, into wrong glyphs (ADR-0176).
 */

const QUOTE = /["'\u201c\u201d\u2018\u2019]/;
/** A bracket or a dash: a mark straight after one opens. */
const OPENS_AFTER = /[([{\u27e8\-\u2012-\u2015]/;

/** What follows a closing mark, so speech cut off by a dash still closes. */
const CLOSES_BEFORE = /[.,;:!?)\]}]/;

const isBlank = (char: string): boolean => char === "" || /\s/u.test(char);

/**
 * `family` is the marks of this kind, straight and curly; `isQuoteAt` rules out
 * apostrophes and measurement marks. Both matter only for a mark with blank
 * space on both sides, which is paired by counting within its paragraph.
 */
export function opensQuote(
  text: string,
  index: number,
  family: string,
  isQuoteAt: (at: number) => boolean,
): boolean {
  // Look past neighbouring marks, so nested quotes read the same way.
  let before = index - 1;
  while (QUOTE.test(text.charAt(before))) before -= 1;
  let after = index + 1;
  while (QUOTE.test(text.charAt(after))) after += 1;
  const previous = text.charAt(before);
  const next = text.charAt(after);
  if (!isBlank(previous)) {
    return OPENS_AFTER.test(previous) && !isBlank(next) && !CLOSES_BEFORE.test(next);
  }
  if (!isBlank(next)) return true;
  const start = Math.max(text.lastIndexOf("\n", index), text.lastIndexOf("\r", index)) + 1;
  const marks = text
    .slice(start, index)
    .split("")
    .filter((char, offset) => family.includes(char) && isQuoteAt(start + offset));
  return marks.length % 2 === 0;
}

export function isBetweenWordChars(text: string, start: number, end: number): boolean {
  const before = start > 0 ? (text[start - 1] ?? "") : "";
  const after = end < text.length ? (text[end] ?? "") : "";
  return before.length > 0 && after.length > 0 && /\w/.test(before) && /\w/.test(after);
}

/**
 * Whether a quote sits against a digit (GA-6).
 *
 * `5'9"` is feet and inches, not a quoted word: the marks are unit
 * abbreviations, and rewriting them to curly glyphs would corrupt a measurement.
 * `isBetweenWordChars` cannot tell the difference — `\w` counts a digit as a word
 * character — so the quote checks apply this separate, digit-specific exclusion
 * before they report anything.
 */
export function isDigitAdjacent(text: string, start: number, end: number): boolean {
  const before = start > 0 ? (text[start - 1] ?? "") : "";
  const after = end < text.length ? (text[end] ?? "") : "";
  return /\d/u.test(before) || /\d/u.test(after);
}

/** A single mark that is a quote: not an apostrophe and not a measurement. */
export function isSingleQuoteMark(text: string, at: number): boolean {
  return !isBetweenWordChars(text, at, at + 1) && !isDigitAdjacent(text, at, at + 1);
}
