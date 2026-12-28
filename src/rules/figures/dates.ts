/** Dates that cannot be, weekdays that do not fit, and the time between two dates (SB-13). */
import { datesIn, type NoteDate } from "../integrity/notes/figures";
import { sentencesOf } from "../integrity/notes/sentence";
import { NOTHING, type FigureCheck, type FigureDifference } from "./types";

const MONTHS =
  "January February March April May June July August September October November December".split(
    " ",
  );
const DAYS = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ");
const MONTH = `(${MONTHS.map((m) => `${m.slice(0, 3)}(?:${m.slice(3)})?`).join("|")}|Sept)`;
const DAY_FIRST = new RegExp(
  `(?<![\\p{L}\\p{N}.,/£$€-])(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b(?:,?\\s+(\\d{4})\\b)?`,
  "gu",
);
const MONTH_FIRST = new RegExp(
  `(?<![\\p{L}\\p{N}])${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?,\\s*(\\d{4})\\b`,
  "gu",
);
const NUMBERS = /(?<![\p{L}\p{N}./-])(\d{1,2})([/.])(\d{1,2})\2((?:19|20)\d\d)(?![\p{L}\p{N}/-])/gu;

const daysIn = (month: number, year: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();
const monthOf = (word: string): number =>
  MONTHS.findIndex((m) => m.slice(0, 3) === word.slice(0, 3)) + 1;
export const dayNumber = ({ year, month, day }: NoteDate): number =>
  Date.UTC(year, month - 1, day) / 864e5;

export function checkCalendar(text: string): FigureCheck {
  const differences: FigureDifference[] = [];
  let read = 0;
  const check = (match: RegExpMatchArray, day: number, month: number, year: number): void => {
    read += 1;
    const most = daysIn(month, year);
    if (day >= 1 && day <= most) return;
    const start = match.index ?? 0;
    differences.push({
      kind: "date",
      start,
      end: start + match[0].length,
      message: `There is no ${match[0].trim()}. ${MONTHS[month - 1] ?? ""}${month === 2 && year !== 2000 ? ` ${year}` : ""} has ${most} days.`,
    });
  };
  for (const match of text.matchAll(DAY_FIRST)) {
    // With no year given, 29 February may be in a leap year.
    check(match, Number(match[1]), monthOf(match[2] ?? ""), Number(match[3] ?? 2000));
  }
  for (const match of text.matchAll(MONTH_FIRST)) {
    check(match, Number(match[2]), monthOf(match[1] ?? ""), Number(match[3]));
  }
  for (const match of text.matchAll(NUMBERS)) {
    const [a, b, year] = [Number(match[1]), Number(match[3]), Number(match[4])];
    // 3/4/2021 may put the month first; only a date wrong both ways is reported.
    const fits = (day: number, month: number): boolean =>
      month >= 1 && month <= 12 && day >= 1 && day <= daysIn(month, year);
    read += 1;
    if (fits(a, b) || fits(b, a)) continue;
    const { index: start } = match;
    const message = `There is no date ${match[0]}.`;
    differences.push({ kind: "date", start, end: start + match[0].length, message });
  }
  datesIn(text).forEach((date) => {
    if (date.day === 0 || date.ambiguous || date.day > daysIn(date.month, date.year)) return;
    const before = /\b(\p{Lu}\p{Ll}+day),?\s+(?:the\s+)?$/u.exec(text.slice(0, date.start));
    const named = before?.[1] ?? "";
    if (before === null || !DAYS.includes(named)) return;
    const actual = DAYS[new Date(dayNumber(date) * 864e5).getUTCDay()] ?? "";
    if (actual === named) return;
    differences.push({
      kind: "date",
      start: before.index,
      end: date.end,
      message: `${date.raw} was a ${actual}, not a ${named}. Either the day or the date may be right.`,
    });
  });
  return { differences, read, unread: 0 };
}

const COUNTS = "one two three four five six seven eight nine ten eleven twelve".split(" ");
const LENGTH = `(\\d{1,4}|${COUNTS.join("|")})[\\s-]+(?:(calendar|working|business|clear)\\s+)?(days?|weeks?|months?|years?)`;
/** "28 days later", "a period of 28 days", "(28 days)": the time between the two dates before it. */
const AFTERWARDS = new RegExp(
  `^[\\s,;:(–—-]*(?:(?:which|that|this|it|so|and|therefore|or|i\\.e\\.|is|was|were|are|a|an|the|period|delay|total|gap|interval|duration|of|being|giving|making|lasting|equals|amounts|comes|to|in|some)\\s+)*(?<about>(?:about|approximately|around|nearly|almost|over|just|more|less|than|under)\\s+)*${LENGTH}\\b(?<rest>.{0,24})`,
  "iu",
);
/** "10 days excluding weekends" leaves days out, and which ones cannot be known. */
const LEAVES_OUT = /\b(?:excluding|not counting|ignoring|omitting|net of|less|without)\b/iu;
/** "10 days after the instruction" measures from something else. */
const FROM_ELSEWHERE = /^\s*(?:after|before|from|of|notice|prior|following|since|to|per|for)\b/iu;
const BETWEEN = /\b(?:from|between)\s+(?:\p{Lu}\p{Ll}+day,?\s+)?$/iu;

const RUN_ON = /^\s*(?:later|late|earlier|early|afterwards|behind|apart)\b/iu;

/** Whether the stated length fits, counting one or both of the end days. */
function fits(first: NoteDate, second: NoteDate, length: number, unit: string): boolean {
  const days = Math.abs(dayNumber(second) - dayNumber(first));
  if (unit.startsWith("day")) return length === days || length === days + 1;
  if (unit.startsWith("week")) return Math.abs(days / 7 - length) <= 0.5;
  const months = Math.abs((second.year - first.year) * 12 + second.month - first.month);
  if (unit.startsWith("month")) return Math.abs(months - length) <= 1;
  return Math.abs(months / 12 - length) <= 0.5;
}

export function checkIntervals(text: string): FigureCheck {
  const dates = datesIn(text);
  if (dates.length < 2) return NOTHING;
  const sentences = sentencesOf(text);
  const differences: FigureDifference[] = [];
  let read = 0;
  let unread = 0;
  sentences.forEach((sentence, i) => {
    const inside = dates.filter((d) => d.start >= sentence.start && d.end <= sentence.end);
    const last = inside[inside.length - 1];
    if (last === undefined) return;
    const following = text.slice(last.end, sentence.end);
    const match = AFTERWARDS.exec(following);
    // "of which 5 days were wet" counts part of the time.
    if (match === null || /^[\s,(]*of (?:which|these|those)\b/iu.test(following)) return;
    // "…22 November 2010, the 5-year period" is a period named earlier.
    if (/^\s*[,;]\s*(?:the|this|that|its)\s+\S+-(?:day|week|month|year)/iu.test(following)) return;
    const [, , size = "", kind = "", unit = ""] = match;
    const rest = match.groups?.["rest"] ?? "";
    if (FROM_ELSEWHERE.test(rest)) return;
    let first = inside.length === 2 ? inside[0] : undefined;
    // "The work began on 20 January. It should have begun on 6 January, so it was 2 weeks late."
    const previous = sentences[i - 1];
    if (inside.length === 1 && previous !== undefined && RUN_ON.test(rest)) {
      const earlier = dates.filter((d) => d.start >= previous.start && d.end <= previous.end);
      if (earlier.length === 1) [first] = earlier;
    }
    if (first === undefined) return;
    const usable = [first, last].every((d) => d.day > 0 && !d.ambiguous);
    const inexact = /working|business|clear/iu.test(kind) || LEAVES_OUT.test(rest);
    if (!usable || inexact || match.groups?.["about"] !== undefined) {
      unread += 1;
      return;
    }
    read += 1;
    const stated = COUNTS.indexOf(size.toLowerCase()) + 1 || Number(size);
    const days = Math.abs(dayNumber(last) - dayNumber(first));
    const isSpan = BETWEEN.test(text.slice(0, first.start));
    // "28 days later" is exact; "from 1 to 28 March" may count one end day or both.
    const agrees =
      /^day/iu.test(unit) && !isSpan
        ? stated === days
        : fits(first, last, stated, unit.toLowerCase());
    if (agrees) return;
    const at = last.end + match[0].length - rest.length;
    const both = isSpan ? `${days} days, or ${days + 1} counting both` : `${days} days`;
    differences.push({
      kind: "date",
      start: first.start < sentence.start ? last.start : first.start,
      end: at,
      message: `${first.raw} to ${last.raw} is ${both}; the text gives ${size} ${unit}.`,
    });
  });
  return { differences, read, unread };
}
