/**
 * What a mark between figures or words is doing, read from the text around it.
 *
 * Two rules may ask the same question of one character, so the answers live here. Each
 * answers no when it cannot tell: a wrong yes would offer to change a figure, a reference
 * or a web address.
 */
import { isThousandsGroupMark } from "./text";

const REACH = 40;
const SPACE = "[ \\u00a0\\u202f]";
const SPACE_GROUPED = new RegExp(
  `(?<![\\p{L}\\d.,;:”’"\')\\]–-]|[\\d%.~<>¶”"]\\s|\\d\\s(?:&|and)\\s)\\d{1,3}(?:${SPACE}\\d{3}){1,3}(?![\\d]|${SPACE}?[\\d~<>])`,
  "gu",
);
/** "Phase 2 300" may be a label and a sum. */
const LABEL_BEFORE =
  /(?<!\p{L})(?:annex|appendix|area|article|block|chapter|class|column|day|drawing|exhibit|figure|grade|group|item|level|lot|month|no|note|option|page|paragraph|part|phase|plot|room|row|rule|schedule|section|stage|table|tower|type|unit|vol|volume|week|year|zone)s?\.?\s$/iu;

/** Whether a whole number is grouped by its spaces, and is not two cells or two numbers. */
export function isSpaceGrouped(text: string, start: number, end: number): boolean {
  const from = Math.max(0, start - REACH);
  const near = text.slice(from, end + REACH);
  return [...near.matchAll(SPACE_GROUPED)].some(
    (match) =>
      // A match at the edge of what was read may be the middle of a longer run.
      (match.index > 0 || from === 0) &&
      (match.index + match[0].length < near.length || end + REACH >= text.length) &&
      from + match.index <= start &&
      from + match.index + match[0].length >= end &&
      !LABEL_BEFORE.test(near.slice(0, match.index)),
  );
}

/** Whether this one mark separates thousands: "1,000", "1.000" or "1 000", not "Q4 2018". */
export function groupsThousands(text: string, index: number): boolean {
  if (!isThousandsGroupMark(text, index)) return false;
  return !/\s/u.test(text.charAt(index)) || isSpaceGrouped(text, index, index + 1);
}

const REFERENCE_BEFORE =
  /(?:\p{L}[.)\]”’"]*|(?<!\p{L})(?:p|pp|nos?|notes?|paras?|paragraphs?|sections?|clauses?|figures?|tables?|items?|pages?|appendices|zones?|rows?|articles?|rules?)\.?\s|\d-)$/iu;

/** Whether "62,63" lists two notes or pages, or "2016,133" is a year and a note. */
export function listsReferences(text: string, comma: number): boolean {
  const before = /\d+$/u.exec(text.slice(Math.max(0, comma - 12), comma))?.[0] ?? "";
  const start = comma - before.length;
  const after = /^\d+/u.exec(text.slice(comma + 1, comma + 13))?.[0] ?? "";
  return (
    [before, after].some((figure) => /^(?:19|20)\d{2}$/u.test(figure)) ||
    (before.length >= 4 && after.length >= 4) ||
    /\d,$/u.test(text.slice(Math.max(0, start - 2), start)) ||
    /^,\d/u.test(text.slice(comma + 1 + after.length)) ||
    REFERENCE_BEFORE.test(text.slice(Math.max(0, start - 14), start))
  );
}

/** Whether a position is part of a web address or a file name. */
export function insideAddress(text: string, index: number): boolean {
  let start = index;
  let end = index;
  while (start > 0 && !/\s/u.test(text.charAt(start - 1))) start -= 1;
  while (end < text.length && !/\s/u.test(text.charAt(end))) end += 1;
  return /:\/\/|(?:^|[(<"“])www\.|\.(?:com|org|net|gov|uk|eu|pdf|docx?|xlsx?|html?)(?:\/|$|[).,;])/iu.test(
    text.slice(start, end),
  );
}

/** "3.3.94" and "10.2.12" number a section; "03.04.21" and "3.4.2021" are dates. */
const SECTION_NUMBER = /^(?!0|\d{1,2}\.0)\d{1,2}\.\d{1,2}\.\d{2,3}$/u;

/** Whether figures shaped like a date are one, and not a section, a span or an address. */
export function mayBeDate(text: string, start: number, end: number): boolean {
  if (SECTION_NUMBER.test(text.slice(start, end)) || insideAddress(text, start)) return false;
  // "8990/91-92" numbers an issue. A date has one mark throughout.
  if (new Set(text.slice(start, end).match(/[-/.]/gu)).size > 1) return false;
  // Dates side by side head the columns of a table or a series.
  const isSeries =
    /\d[-/.]\d{1,2}[-/.]\d{2,4}\s+$/u.test(text.slice(Math.max(0, start - 12), start)) ||
    /^\s+\d{1,4}[-/.]\d{1,2}[-/.]\d/u.test(text.slice(end, end + 12));
  if (isSeries) return false;
  return (
    !/\d[-/.]$/u.test(text.slice(Math.max(0, start - 2), start)) &&
    !/^[-/.]\d/u.test(text.slice(end, end + 2))
  );
}

const ASIDE_WORD =
  /^(?:a|an|the|and|but|or|nor|so|yet|as|at|for|from|if|of|to|with|which|who|that|this|these|those|it|he|she|they|we|i|is|was|are|were|not|when|where|while|because|although|though|however)$/iu;

/** "cost–benefit" and "London–Paris" join two words; "the wall–which fell–was" does not. */
export function joinsWords(text: string, start: number, end: number): boolean {
  // "C–0390", an exhibit's number.
  const isCode =
    /(?<!\p{L})\p{Lu}{1,6}$/u.test(text.slice(Math.max(0, start - 7), start)) &&
    /^\d/u.test(text.slice(end, end + 1));
  if (isCode) return true;
  const before = /\p{L}+$/u.exec(text.slice(Math.max(0, start - REACH), start))?.[0];
  const after = /^\p{L}+/u.exec(text.slice(end, end + REACH))?.[0];
  if (before === undefined || after === undefined) return false;
  // "first–of–a–kind": single words between one dash and the next.
  const chained =
    /\p{L}[-–—]$/u.test(
      text.slice(Math.max(0, start - before.length - 2), start - before.length),
    ) || /^[-–—]\p{L}/u.test(text.slice(end + after.length, end + after.length + 2));
  if (chained) return true;
  return !ASIDE_WORD.test(before) && !ASIDE_WORD.test(after);
}

/** Whether a currency symbol heads a column of figures: "$ 95%", "1,200 $ 1,087 $". */
export function isColumnSymbol(text: string, start: number, end: number): boolean {
  if (end === start) return false;
  const before = text.slice(Math.max(0, start - 8), start).replace(/\p{Sc}$/u, "");
  const after = text.slice(end, end + 24);
  return /(?:^|[\n\r\t]|[\d)$%-])\s*$/u.test(before) || /^[\d.,]+\s*(?:%|\p{Sc})/u.test(after);
}

const LIST_LABEL = /(?:^|[\s;:,])(?:\d{1,3}|\p{L}|[ivxIVX]{1,4})$/u;

/**
 * Where a quotation mark or bracket stands in a paragraph that holds an odd number of them.
 *
 * "a) the roof; b) the walls" closes nothing, 6" is a length, and a quotation of several
 * paragraphs opens each one and is closed only in the last.
 */
export function unpairedMarks(
  line: string,
  marks: readonly string[],
  next: string | undefined,
): readonly number[] {
  let open = 0;
  const at = [...line].reduce<{ index: number; found: number[] }>(
    ({ index, found }, char) => {
      const after = index + char.length;
      if (!marks.includes(char)) return { index: after, found };
      if (char === "(") open += 1;
      else if (char === ")" && open > 0) open -= 1;
      else if (char === ")" && LIST_LABEL.test(line.slice(Math.max(0, index - 6), index)))
        return { index: after, found };
      else if (char === '"' && /\d$/u.test(line.slice(0, index)) && found.length % 2 === 0)
        return { index: after, found };
      return { index: after, found: [...found, index] };
    },
    { index: 0, found: [] },
  ).found;
  if (at.length % 2 === 0) return [];
  const isQuotes = !marks.includes("(");
  const goesOn = isQuotes && marks.includes(next?.trimStart().charAt(0) ?? "");
  return goesOn && line.charAt(at[at.length - 1] ?? 0) !== "\u201d" ? [] : at;
}
