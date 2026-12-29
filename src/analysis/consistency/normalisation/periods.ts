/** Dates and periods as a sentence words them, shared by every check that reads them. */

export const MONTH =
  "(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)";
const DAY = "\\d{1,2}(?:st|nd|rd|th)?";
export const DATE = `(?:(?:${DAY}\\s+)?${MONTH}\\b(?:\\s+\\d{4})?|${MONTH}\\s+${DAY}(?:,?\\s+\\d{4})?|\\d{1,2}[./]\\d{1,2}[./]\\d{2,4}|\\d{4}-\\d{2}-\\d{2})`;
/** A day of a month, with or without "th" and a year: "6th March 2023". */
export const DAY_DATE = `${DAY}\\s+${MONTH}\\b(?:\\s+\\d{4})?`;

const SPAN = new RegExp(
  `\\b(?:[Ff]rom\\s+(?:${DATE}|${DAY})\\s+(?:to|until|till|up to|through to)\\b|[Bb]etween\\s+(?:${DATE}|${DAY})\\s+and\\s+${DATE})`,
  "u",
);
/** "Moved from 3 May to 9 May" changes a date; it is not a period. */
const MOVED =
  /\b(?:moved|changed|revised|amended|brought|put back|rescheduled|deferred|postponed|slipped)\b/iu;

/** "Runs from 4 May to completion": neither end of it is the date of an event. */
export const givesPeriod = (words: string): boolean => SPAN.test(words) && !MOVED.test(words);

const ENDS = new RegExp(
  `\\b(?:[Ff]rom\\s+${DATE}\\s+(?:to|until|till|up to|through to)|[Bb]etween\\s+${DATE}\\s+and)\\s+(${DATE})`,
  "u",
);

/** The date a period ends on, where both ends are dates. */
export const periodEnd = (words: string): string | undefined =>
  givesPeriod(words) ? ENDS.exec(words)?.[1] : undefined;

/** One spelling of a day and month, so "6th Sept 2023" and "6 September 2023" are one. */
export const dayKey = (date: string): string => {
  const [day = "", month = "", year] = date.toLowerCase().split(/\s+/);
  return [day.replace(/\D+$/, ""), month.slice(0, 3), year].filter(Boolean).join(" ");
};
