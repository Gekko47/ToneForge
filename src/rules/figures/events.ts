/**
 * The order two events are said to have happened in, against the dates given for them, and
 * a length worked out as one date minus another (SB-2, SB-13).
 *
 * An event is matched only by the very words the report uses for it both times, so
 * "Inspection IR-06" is never taken for another inspection.
 */
import { datesIn, type NoteDate } from "../integrity/notes/figures";
import { sentencesOf } from "../integrity/notes/sentence";
import type { ReadableText } from "../reportPlace";
import { dayNumber } from "./dates";
import { NOTHING, type FigureCheck, type FigureDifference } from "./types";

export interface EventDifference extends FigureDifference {
  readonly entry: ReadableText;
}

const HAPPENED = String.raw`(?:actually\s+)?(?:occurred|happened|took place|was held|was carried out)`;
const DATED = new RegExp(
  String.raw`^(?:\[[^\]]*\]\s*)?(.{4,90}?)\s+${HAPPENED}\s+(?:at\s+\d{1,2}[:.]\d{2}\s+)?on\s+$`,
  "iu",
);
const ORDERED = new RegExp(
  String.raw`^(?:\[[^\]]*\]\s*)?(.{4,90}?)\s+${HAPPENED}\s+(?:shortly\s+|immediately\s+|well\s+|some time\s+)?(before|after)\s+([^.,;:()]{4,90})`,
  "iu",
);
/** A plan, a supposition or a report of what somebody said is not a statement of what happened. */
const NOT_STATED =
  /\b(?:if|would|should|could|may have|may be|might|planned|proposed|forecast|scheduled|alleg\w+|claims?|contends?|according to|not)\b/iu;

const nameOf = (words: string): string =>
  words
    .trim()
    .toLowerCase()
    .replace(/^(?:the|an?)\s+/u, "")
    .replace(/\s+/gu, " ");

interface DatedEvent {
  readonly date: NoteDate;
  readonly name: string;
}

export function checkEventOrder(entries: readonly ReadableText[]): EventDifference[] {
  const events = new Map<string, DatedEvent | null>();
  const orders: { entry: ReadableText; start: number; match: RegExpExecArray }[] = [];
  entries.forEach((entry) => {
    const { text } = entry;
    if (!/occurred|happened|took place|was held|was carried out/iu.test(text)) return;
    const dates = datesIn(text);
    sentencesOf(text).forEach(({ start, end }) => {
      const sentence = text.slice(start, end);
      if (NOT_STATED.test(sentence) || entry.quoted(start, end)) return;
      const ordered = ORDERED.exec(sentence);
      if (ordered !== null) orders.push({ entry, start, match: ordered });
      const [date, another] = dates.filter((each) => each.start >= start && each.end <= end);
      if (date === undefined || another !== undefined || date.day === 0 || date.ambiguous) return;
      const words = DATED.exec(text.slice(start, date.start))?.[1];
      if (words === undefined) return;
      const name = nameOf(words);
      const known = events.get(name);
      // Dated twice and differently: that is another difference, and settles no order.
      if (known !== undefined && (known === null || dayNumber(known.date) !== dayNumber(date))) {
        events.set(name, null);
      } else events.set(name, { date, name: words.trim() });
    });
  });
  return orders.flatMap(({ entry, start, match }) => {
    const [whole, one = "", order = "", two = ""] = match;
    const [first, second] = [events.get(nameOf(one)), events.get(nameOf(two))];
    if (first == null || second == null) return [];
    const apart = dayNumber(second.date) - dayNumber(first.date);
    if (apart === 0 || apart > 0 === (order.toLowerCase() === "before")) return [];
    const message = `“${one.trim()}” is dated ${first.date.raw} and “${two.trim()}” ${second.date.raw}, which is the other way round.`;
    return [{ kind: "date", entry, start, end: start + whole.trimEnd().length, message } as const];
  });
}

const MONTH =
  "(?:January|February|March|April|May|June|July|August|September|October|November|December)";
const MINUS = new RegExp(
  `(?<!\\d)(\\d{1,2} ${MONTH})( \\d{4})?\\s+(?:minus|less)\\s+(\\d{1,2} ${MONTH})( \\d{4})?`,
  "gu",
);
const LENGTH = /(?<![\d.,-])(\d{1,4})[ \u00a0-](?:calendar\s+)?days?\b/giu;

/** "exactly 14 calendar days, measured as 15 March minus 1 March 2026". */
export function checkDatesTakenAway(text: string): FigureCheck {
  if (!/\d (?:\p{Lu}\p{Ll}+)(?: \d{4})?\s+(?:minus|less)\s/u.test(text)) return NOTHING;
  const differences: FigureDifference[] = [];
  let read = 0;
  let unread = 0;
  const sentences = sentencesOf(text);
  for (const match of text.matchAll(MINUS)) {
    const [whole, last = "", lastYear, first = "", firstYear] = match;
    const year = lastYear ?? firstYear;
    const sentence = sentences.find(({ start, end }) => match.index >= start && match.index < end);
    if (year === undefined || sentence === undefined) continue;
    const [from] = datesIn(`${first}${firstYear ?? year}`);
    const [to] = datesIn(`${last}${lastYear ?? year}`);
    const [length, another] = [...text.slice(sentence.start, sentence.end).matchAll(LENGTH)];
    if (from === undefined || to === undefined || length === undefined || another !== undefined) {
      unread += 1;
      continue;
    }
    read += 1;
    const days = dayNumber(to) - dayNumber(from);
    if (days === Number(length[1])) continue;
    const at = sentence.start + length.index;
    differences.push({
      kind: "date",
      start: Math.min(at, match.index),
      end: Math.max(at + length[0].length, match.index + whole.length),
      message: `${whole} is ${days} days; the text gives ${length[0]}.`,
    });
  }
  return { differences, read, unread };
}
