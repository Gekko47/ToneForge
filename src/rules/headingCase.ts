/** `capitalisation.headingCase`: the convention this house writes headings in. */

import type { Finding } from "../core/domain/Finding";
import type { CapitalisationProfile } from "../core/domain/StyleProfile";
import { makeFinding } from "./languageFinding";

export interface MatchRange {
  start: number;
  end: number;
}

/**
 * The paragraph style names that mark a paragraph as a heading.
 *
 * Matched on the name because that is all the reader gives us, and a localized
 * Word reports "Überschrift 1" where an English one says "Heading 1". The
 * consequence is that this rule is **silent on a non-English host**, which is the
 * safe direction: a heading-case check that cannot tell a heading from a body
 * paragraph must not guess. Stated here rather than discovered by a German user
 * reporting that ToneForge finds nothing.
 */
const HEADING_STYLE = /^(heading|title|subtitle)\b/iu;

/**
 * The words left lower case inside a title-case heading.
 *
 * The usual English rule, and a house can overrule it by listing a word in
 * `properNouns` — which is checked first, so a house that capitalises "The" in
 * "The Sun Report" wins over this list.
 */
const TITLE_CASE_MINOR_WORDS: ReadonlySet<string> = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "but",
  "by",
  "for",
  "from",
  "in",
  "into",
  "nor",
  "of",
  "off",
  "on",
  "onto",
  "or",
  "over",
  "per",
  "so",
  "the",
  "to",
  "up",
  "via",
  "with",
  "yet",
]);

/**
 * Every paragraph the reader has told us is a heading, as a span.
 *
 * `styleByStart` is keyed by paragraph start, so the paragraphs are the gaps
 * between consecutive keys — the same reconstruction `styleAt` relies on when it
 * resolves an arbitrary offset. An absent or empty map names no paragraph, and
 * the honest answer to "which paragraphs are headings" on such a scan is none.
 */
export function headingParagraphs(
  text: string,
  styleByStart: ReadonlyMap<number, string> | undefined,
): MatchRange[] {
  if (styleByStart === undefined || styleByStart.size === 0) return [];
  const starts = [...styleByStart.keys()].sort((left, right) => left - right);
  const heads: MatchRange[] = [];
  starts.forEach((start, index) => {
    const style = styleByStart.get(start);
    if (style === undefined || !HEADING_STYLE.test(style.trim())) return;
    const next = starts[index + 1];
    const end = next === undefined ? text.length : next;
    if (end > start) heads.push({ start, end });
  });
  return heads;
}

/**
 * Whether an offset falls inside any of the given spans.
 *
 * Gives a heading paragraph precedence over the prohibited-capital list (E3,
 * GA-7): a heading's words are capitalised by the heading convention, so a
 * mid-heading capital is that convention at work, not a common noun wrongly
 * capitalised.
 */
export function withinRange(offset: number, ranges: readonly MatchRange[]): boolean {
  return ranges.some((range) => offset >= range.start && offset < range.end);
}

interface Recased {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

const REPORTED = {
  upper: "A heading is written in upper case in this house",
  title: "A heading is written in title case in this house",
  sentence: "A heading is written in sentence case, so only its first word is capitalised",
} as const;
type HeadingCase = keyof typeof REPORTED;

/** The words of one heading that the convention writes differently. */
function wordsToRecase(
  heading: string,
  wanted: HeadingCase,
  keeps: (start: number, word: string) => boolean,
): Recased[] {
  let colonAt = heading.indexOf(":");
  return [...heading.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)].flatMap((match, index) => {
    const word = match[0];
    const start = match.index;
    const recased = (text: string): Recased[] =>
      text === word ? [] : [{ start, end: start + word.length, text }];
    if (wanted === "upper") return recased(word.toUpperCase());
    // Every style in use lets the word a colon introduces open with a capital.
    const opens = index === 0 || (colonAt !== -1 && colonAt < start);
    if (index > 0 && opens) colonAt = -1;
    if (opens || keeps(start, word)) return [];
    if (wanted === "title") {
      // A small word given a capital is left: lowering it may take one from a name.
      if (TITLE_CASE_MINOR_WORDS.has(word.toLowerCase())) return [];
      return recased(word.charAt(0).toUpperCase() + word.slice(1));
    }
    return word === word.toUpperCase() ? [] : recased(word.charAt(0).toLowerCase() + word.slice(1));
  });
}

/**
 * One finding for each heading, over the words that differ.
 *
 * Raising a letter cannot change which word it is, so `upper` and `title` are
 * correctable. Lowering one can take the capital from a name nobody listed, so
 * `sentence` offers a correction only when every word it would lower is a small word or
 * is written in lower case in the document's own prose.
 */
export function checkHeadingCase(
  text: string,
  rules: CapitalisationProfile,
  headings: readonly MatchRange[],
): Finding[] {
  // `undefined` is "not chosen", which is not the same answer as sentence case.
  const wanted = rules.headingCase;
  if (wanted === undefined) return [];
  const names = rules.properNouns.map((noun) => noun.trim().toLowerCase()).filter(Boolean);
  const proseWords = (): ReadonlySet<string> => {
    let from = 0;
    const prose = headings.map(({ start, end }) => {
      const part = text.slice(from, start);
      from = end;
      return part;
    });
    const words = [...prose, text.slice(from)].join(" ").match(/(?<!\p{L})\p{Ll}[\p{L}'’-]*/gu);
    return new Set(words ?? []);
  };
  let prose: ReadonlySet<string> | undefined;

  return headings.flatMap((paragraph) => {
    const raw = text.slice(paragraph.start, paragraph.end);
    const heading = raw.trim();
    const headingStart = paragraph.start + (raw.length - raw.trimStart().length);
    const lower = heading.toLowerCase();
    const named = names.flatMap((name) => {
      const at = lower.indexOf(name);
      return at < 0 ? [] : [{ start: at, end: at + name.length }];
    });
    const words = wordsToRecase(heading, wanted, (start) => withinRange(start, named));
    const [first] = words;
    const last = words.at(-1);
    if (first === undefined || last === undefined) return [];
    const actual = heading.slice(first.start, last.end);
    let from = first.start;
    const parts = words.map((word) => {
      const part = heading.slice(from, word.start) + word.text;
      from = word.end;
      return part;
    });
    const expected = parts.join("");
    const safe =
      wanted !== "sentence" ||
      words.every((word) => {
        if (TITLE_CASE_MINOR_WORDS.has(word.text)) return true;
        prose ??= proseWords();
        return prose.has(word.text);
      });
    // A note's mark inside the span would be written over with the words.
    const exact = safe && !/[\u0000-\u001f]/.test(actual);
    return [
      makeFinding({
        category: "language.capitalisation.headingCase",
        ruleId: "language/capitalisation",
        profilePath: "language.capitalisation.headingCase",
        range: {
          start: headingStart + first.start,
          end: headingStart + last.end,
          unit: "character",
        },
        message: REPORTED[wanted],
        severity: "warning",
        actual,
        expected: exact ? expected : "",
        correctionAvailable: exact,
        ...(exact
          ? {}
          : {
              correctionReason: "One of these words may be a name, so change the heading in Word.",
            }),
      }),
    ];
  });
}
