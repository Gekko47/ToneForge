/**
 * Shared deterministic sentence-span scanner.
 *
 * Scans the complete accept-all `fullText` once and returns absolute document
 * offsets, so Substance, Tone and cross-engine links resolve the same sentence
 * boundaries. The scanner protects the closed abbreviation list, decimal
 * numbers and initials, and treats a line break as a boundary so a sentence
 * never spans two paragraphs.
 */

import { z } from "zod";

export const SentenceSpanSchema = z
  .object({
    index: z.number().int().nonnegative(),
    start: z.number().int().nonnegative(),
    end: z.number().int().nonnegative(),
  })
  .strict()
  .refine((span) => span.start < span.end, {
    message: "SentenceSpan.start must be before end",
    path: ["start"],
  });

export type SentenceSpan = z.infer<typeof SentenceSpanSchema>;

/** Closed single-word abbreviations; `e.g.`, `i.e.` and `v.` are single letters. */
export const PROTECTED_ABBREVIATIONS = [
  "etc",
  "mr",
  "mrs",
  "ms",
  "dr",
  "prof",
  "rev",
  "hon",
  "st",
  "ltd",
  "inc",
  "llp",
  "llc",
  "plc",
  "corp",
  "co",
  "jr",
  "sr",
  "mt",
  "ft",
  "vs",
  "cf",
  "vol",
  "ch",
  "pp",
  "ed",
  "eds",
  "dept",
  "est",
  "gen",
  "col",
  "capt",
  "lt",
  "sgt",
  "gov",
  "pres",
  "misc",
  "no",
  "fig",
  "approx",
  "para",
] as const;

/**
 * Month abbreviations are protected only in a date context, so a sentence
 * ending in a month name (`The hearing may. Next.`) still splits.
 */
const MONTH_ABBREVIATIONS: ReadonlySet<string> = new Set([
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "sept",
  "oct",
  "nov",
  "dec",
]);

const ABBREVIATIONS: ReadonlySet<string> = new Set(PROTECTED_ABBREVIATIONS);
/** The last is the character that Word gives for a footnote or endnote mark. */
const CLOSING_MARKS = new Set(["'", '"', "\u2019", "\u201d", ")", "]", "}", "\u00bb", "\u0002"]);
const REPEATED_TERMINATORS = new Set([".", "!", "?"]);

function isWhitespace(char: string): boolean {
  return /\s/.test(char);
}

function isLetter(char: string): boolean {
  return /[A-Za-z]/.test(char);
}

function isDigit(char: string): boolean {
  return /\d/.test(char);
}

function wordBefore(text: string, end: number): { start: number; word: string } {
  let start = end;
  while (start > 0 && isLetter(text.charAt(start - 1))) start -= 1;
  return { start, word: text.slice(start, end) };
}

function previousWord(text: string, end: number): string {
  let cursor = end;
  while (cursor > 0 && isWhitespace(text.charAt(cursor - 1))) cursor -= 1;
  const { word } = wordBefore(text, cursor);
  return word.toLowerCase();
}

function dayBefore(text: string, wordStart: number): boolean {
  let end = wordStart;
  while (end > 0 && isWhitespace(text.charAt(end - 1))) end -= 1;
  let start = end;
  while (start > 0 && isDigit(text.charAt(start - 1))) start -= 1;
  if (start === end) return false;
  const before = start > 0 ? text.charAt(start - 1) : "";
  if (before === "." || isDigit(before) || isLetter(before)) return false;
  const day = Number(text.slice(start, end));
  return Number.isInteger(day) && day >= 1 && day <= 31;
}

function digitAfter(text: string, periodIndex: number): boolean {
  let cursor = periodIndex + 1;
  while (cursor < text.length && isWhitespace(text.charAt(cursor))) cursor += 1;
  return cursor < text.length && isDigit(text.charAt(cursor));
}

function protectedAbbreviation(text: string, periodIndex: number): boolean {
  const { start, word } = wordBefore(text, periodIndex);
  if (word.length === 0) return false;
  const lower = word.toLowerCase();
  if (word.length === 1) return true;
  if (ABBREVIATIONS.has(lower)) return true;
  if (MONTH_ABBREVIATIONS.has(lower)) {
    return dayBefore(text, start) || digitAfter(text, periodIndex);
  }
  return lower === "al" && previousWord(text, start) === "et";
}

function isSentenceBoundary(text: string, index: number): boolean {
  const char = text.charAt(index);
  const nextIndex = index + 1;
  const previous = index > 0 ? text.charAt(index - 1) : "";
  const next = nextIndex < text.length ? text.charAt(nextIndex) : "";
  if (char === ".") {
    if (next === ".") return false;
    if (isDigit(previous) && isDigit(next)) return false;
    if (protectedAbbreviation(text, index)) return false;
  }
  let look = nextIndex;
  while (look < text.length && CLOSING_MARKS.has(text.charAt(look))) look += 1;
  if (look >= text.length) return true;
  return isWhitespace(text.charAt(look));
}

/**
 * Scan sentences once, returning trimmed spans with absolute offsets.
 *
 * `baseOffset` is added to both offsets so a caller holding a window over
 * `fullText` can map local scanner coordinates back to the document.
 */
export function scanSentences(text: string, baseOffset = 0): SentenceSpan[] {
  const spans: SentenceSpan[] = [];
  const pushSpan = (start: number, end: number): void => {
    let actualEnd = end;
    while (actualEnd > start && isWhitespace(text.charAt(actualEnd - 1))) actualEnd -= 1;
    if (actualEnd <= start) return;
    spans.push({ index: spans.length, start: baseOffset + start, end: baseOffset + actualEnd });
  };

  let index = 0;
  let sentenceStart = -1;
  while (index < text.length) {
    const char = text.charAt(index);
    if (sentenceStart === -1) {
      if (isWhitespace(char)) {
        index += 1;
        continue;
      }
      sentenceStart = index;
    }
    if (char === "\n" || char === "\r") {
      pushSpan(sentenceStart, index);
      sentenceStart = -1;
      index += 1;
      continue;
    }
    if (char === "." || char === "!" || char === "?") {
      if (isSentenceBoundary(text, index)) {
        let end = index + 1;
        while (end < text.length) {
          const mark = text.charAt(end);
          if (REPEATED_TERMINATORS.has(mark) || CLOSING_MARKS.has(mark)) {
            end += 1;
            continue;
          }
          break;
        }
        pushSpan(sentenceStart, end);
        sentenceStart = -1;
        index = end;
        continue;
      }
    }
    index += 1;
  }
  if (sentenceStart !== -1) pushSpan(sentenceStart, text.length);
  return spans;
}
