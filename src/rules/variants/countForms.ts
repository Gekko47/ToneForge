/**
 * "3 days" beside "three days" (ST-20).
 *
 * Only a count with a unit is read, so "one of the parties" stays quiet. Many houses write
 * small counts in words and larger ones in figures, and draw the line at nine, ten or
 * twelve, so counts are compared only with others that no such rule could separate.
 */
import { NUMBER_WORDS } from "../../shared/utils/preservation";
import { isSentenceInitial } from "./capitalisationText";

const BANDS: readonly (readonly [number, string])[] = [
  [9, "numbers:count-to-nine"],
  [10, "numbers:count-ten"],
  [12, "numbers:count-to-twelve"],
  [20, "numbers:count-to-twenty"],
];
export const COUNT_GROUPS: readonly string[] = BANDS.map(([, group]) => group);

const COUNT = new RegExp(
  `(?<![\\p{L}\\p{N}.,/£$€–-])(${NUMBER_WORDS.join("|")}|\\d{1,2})(?=[ \\u00a0]+(?:(?:calendar|working|business|clear|full|further|more|consecutive)[ \\u00a0]+)*(?:days?|weeks?|months?|years?|hours?)(?![\\p{L}\\p{N}-]))`,
  "giu",
);

/** Most paragraphs hold no unit, and this is far quicker than the pattern above. */
const HAS_UNIT = /day|week|month|year|hour/i;

export function scanCounts(
  text: string,
  emit: (groupKey: string, formId: string, start: number, end: number) => void,
): void {
  if (!HAS_UNIT.test(text)) return;
  for (const match of text.matchAll(COUNT)) {
    const written = match[0].toLowerCase();
    const inWords = NUMBER_WORDS.includes(written);
    const value = inWords ? NUMBER_WORDS.indexOf(written) + 1 : Number(written);
    const band = value === 0 ? undefined : BANDS.find(([limit]) => value <= limit);
    // No sentence opens with a figure, so the word there is not a choice.
    if (band === undefined || isSentenceInitial(text, match.index)) continue;
    // "twenty-five" and "one hundred and three" are not read as counts of five and three.
    if (/(?:-|\bhundred and\s+)$/iu.test(text.slice(0, match.index))) continue;
    emit(
      band[1],
      inWords ? "count-word" : "count-figure",
      match.index,
      match.index + written.length,
    );
  }
}

/** The word for a small count, or undefined past the words this knows. */
export function countWord(value: number): string | undefined {
  return NUMBER_WORDS[value - 1];
}

export function renderCount(
  text: string,
  targetFormId: string,
): { text: string; exact: true } | { manual: string } {
  const at = NUMBER_WORDS.indexOf(text.toLowerCase());
  const value = at >= 0 ? at + 1 : Number(text);
  const word = NUMBER_WORDS[value - 1];
  if (targetFormId === "count-figure" && value > 0) return { text: String(value), exact: true };
  if (targetFormId === "count-word" && word !== undefined) return { text: word, exact: true };
  return { manual: "That count cannot be written the other way." };
}
