/**
 * The figures, dates, links and acronyms a change may not remove.
 *
 * The apply gate refuses any change that drops one. The review reads the same
 * list, so it does not offer a fix the gate would always refuse (ADR-0179).
 *
 * The same thing written another way is still there: "12500" as "12,500", "3" as "three",
 * "2026-03-14" as "14 March 2026". Only rewritings that can be read back to exactly the
 * same value count (ADR-0207).
 */
import { monthNumber } from "./text";

/** "one" is 1. */
export const NUMBER_WORDS: readonly string[] = [
  ...["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"],
  ...["eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen"],
  ...["eighteen", "nineteen", "twenty"],
];

/** A symbol that stands for one currency only. "$" and "¥" do not. */
export const ONE_CURRENCY: Readonly<Record<string, string>> = {
  "£": "GBP",
  "€": "EUR",
  "₹": "INR",
  "₩": "KRW",
};

function preservationLiterals(text: string): string[] {
  const matches =
    text.match(/(?:https?:\/\/\S+|\b\d{4}-\d{2}-\d{2}\b|\b\d+(?:\.\d+)?%?\b|\b[A-Z]{2,}\b)/g) ?? [];
  return Array.from(new Set(matches));
}

/** Every whole figure in the text, without its thousands separators or a leading zero. */
function values(text: string): ReadonlySet<string> {
  const joined = text.replace(/(?<=\d)[,\u00a0\u202f\u2009](?=\d{3}(?!\d))/gu, "");
  const figures = joined.match(/(?<![\p{L}\p{N}.])\d+(?:\.\d+)?(?!\d)/gu) ?? [];
  return new Set(figures.map((figure) => figure.replace(/^0(?=\d)/u, "")));
}

const words = (text: string): string[] => text.toLowerCase().match(/\p{L}+/gu) ?? [];

/** Whether `proposed` holds the date as "14 March 2026" or "March 14, 2026". */
function holdsDate(iso: string, proposed: string): boolean {
  const [year, month, day] = iso.split("-").map(Number);
  const dates = proposed.matchAll(
    /(?<!\d)(?:(\d{1,2})(?:st|nd|rd|th)? (\p{L}{3,9})|(\p{L}{3,9}) (\d{1,2})),? (\d{4})(?!\d)/gu,
  );
  return [...dates].some(
    ([, dayFirst, monthAfter, monthFirst, dayAfter, inYear]) =>
      Number(dayFirst ?? dayAfter) === day &&
      monthNumber(monthAfter ?? monthFirst ?? "") === month &&
      Number(inYear) === year,
  );
}

/** Whether `proposed` holds the same thing written another way. */
function holdsAnotherWay(literal: string, original: string, proposed: string): boolean {
  if (/^\d{4}-\d{2}-\d{2}$/u.test(literal)) return holdsDate(literal, proposed);
  if (/^\d+(?:\.\d+)?$/u.test(literal)) {
    const value = literal.replace(/^0(?=\d)/u, "");
    // Only where the original writes this figure by itself, not as part of a longer one.
    if (!values(original).has(value)) return false;
    const word = NUMBER_WORDS[Number(value) - 1];
    return values(proposed).has(value) || (word !== undefined && words(proposed).includes(word));
  }
  if (
    Object.entries(ONE_CURRENCY).some(([mark, code]) => code === literal && proposed.includes(mark))
  )
    return true;
  // "EMPLOYER" as "Employer". A shorter run of capitals is an acronym, and its case is its name.
  if (literal.length < 6) return false;
  const named = literal.charAt(0) + literal.slice(1).toLowerCase();
  return new RegExp(`(?<![\\p{L}])${named}(?![\\p{L}])`, "u").test(proposed);
}

/** What `proposed` would lose from `original`. */
export function droppedLiterals(original: string, proposed: string): string[] {
  return preservationLiterals(original).filter(
    (literal) => !proposed.includes(literal) && !holdsAnotherWay(literal, original, proposed),
  );
}

/** Why a fix is not offered when it would lose something. */
export function keptTextReason(dropped: readonly string[]): string {
  const named = dropped.map((literal) => `“${literal}”`).join(", ");
  return `ToneForge never removes a number, link or acronym (${named}). Change this in Word.`;
}
