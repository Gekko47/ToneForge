/** Titles of other works in running text, whose capitals say nothing about this report's words. */

interface TitleRange {
  readonly start: number;
  readonly end: number;
}

const WORD = "\\p{Lu}[\\p{L}'’\\-]*";
/** "and the" is left out: "the Engineer and the Contractor" is two roles, not a title. */
const LINK = "(?:(?:of|to|in|on|for|with|from|by)\\s(?:the\\s|an?\\s)?|and\\s|an?\\s)?";
/** "The Fire Safety Engineer" opens a sentence, and is a role of three words. */
const OPENER = "(?!(?:The|An?|This|That|Each|Every|Any|His|Her|Its|My|Our|Their)\\s)";
const RUN = new RegExp(`(?<!\\p{L})${OPENER}${WORD}(?::?\\s${LINK}${WORD}){3,}`, "gu");
const SIDE_BY_SIDE = /\p{Lu}[\p{L}'’-]*:?\s(?=\p{Lu})/gu;

/**
 * "Late Again: An Empirical Study of Harbour Works" is a title. Four capitalised words in a
 * run, most of them side by side, are never the author choosing how to write one of them.
 */
export function titleRanges(text: string): TitleRange[] {
  return [...text.matchAll(RUN)]
    .filter(([run]) => (run.match(SIDE_BY_SIDE) ?? []).length >= 2)
    .map((match) => ({ start: match.index, end: match.index + match[0].length }));
}
