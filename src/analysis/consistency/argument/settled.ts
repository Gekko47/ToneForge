/**
 * Pairs that are not a disagreement, though their words or figures look like one: a part
 * and its total, two named scenarios, and a point the report itself has settled.
 */
import { DATE, DAY_DATE, MONTH } from "../normalisation/periods";
import { quotedValues, type Quoted } from "../verification/valueReparse";
import { remember } from "./related";
import { scenariosIn } from "./scope";
import type { ReportSentence } from "./sentences";

/** "These are two separate visits, not two dates for one." */
const SETTLED =
  /\b(?:(?:these|they|those|the two|both) (?:are|were) (?:two |three )?(?:separate|different|distinct)|(?:do|does) not (?:conflict|contradict)|(?:is|are) not (?:in conflict|inconsistent|contradictory|a contradiction)|no (?:conflict|contradiction|inconsistency) between|not two [\w ]{1,30} for (?:one|the same))\b/i;

/** "Of which", "including", "3 of the 7": the sentence gives a part and its total. */
const PART_OF =
  /\b(?:of which|including|(?:out )?of (?:the |a |that )?(?:total (?:of )?)?[£$€]?\d)/i;

/** "Section 8", "windows 1 and 2": the number labels a place, and counts nothing. */
const LABELS =
  /\b(?:section|table|window|question|paragraph|appendix|figure)s? (?:no\.? ?)?\d+(?:\.\d+)*(?:(?:,| and| to) \d+(?![\d,.]| (?:calendar|working|critical|day|week|month)))*/gi;

/** "7 calendar days" and "7 days" count one thing; "7 working days" counts another. */
const valuesIn = (text: string): Quoted[] =>
  quotedValues(
    text
      .replace(LABELS, "")
      .replace(/(\d) (?:calendar|critical) (?=(?:day|week|month)s?\b)/gi, "$1 ")
      .replace(/(\d) working (?=(?:day|week)s?\b)/gi, "$1 working"),
  );

/** Each of the two compares something else. */
const DIFFERENCE = /\b(?:a|the) difference of\b/i;
/** A statement about one stretch of time, not the whole of it. "At the time of the fire" names an event. */
const LIMITED_TIME =
  /\b(?:(?:at|by) (?:that|this|the) (?:time|stage|point|date)(?! of\b)|(?:in|within|during) (?:that|this|the same) (?:window|period|phase|month|week))\b/i;

/** A sentence that gives its own time, or speaks of all time, contradicts a limited one. */
const OWN_TIME = new RegExp(
  String.raw`\b(?:never|at no time|at all times|always|throughout|(?:in|on|by|during|until|since) (?:${DAY_DATE}|${MONTH}\b))`,
  "i",
);

/**
 * Whether a limited time may be set against the other sentence. An amount for part of the
 * time says nothing of the whole; a statement with a date of its own can still deny it.
 */
function otherTime(other: string): boolean {
  const amounts = valuesIn(other.replace(new RegExp(`${DATE}|\\b\\d{4}\\b`, "g"), ""));
  return OWN_TIME.test(other) && !amounts.some(({ kind }) => kind !== "date");
}

const unitOf = ({ unit }: Quoted): string => unit.replace(/s$/, "");
const keyOf = (unit: string, a: number, b: number): string =>
  `${unit}:${Math.min(a, b)}:${Math.max(a, b)}`;

/** Every part and total that some one sentence puts together. */
function partsAndTotals(sentences: readonly ReportSentence[]): Set<string> {
  const found = new Set<string>();
  sentences.forEach(({ text }) => {
    const values = valuesIn(text).filter(({ kind }) => kind === "number");
    const units = [...new Set(values.map(unitOf).filter((unit) => unit !== ""))];
    // A bare figure takes the unit of the others: "4 weeks and the walls 3".
    if (values.length < 2 || units.length > 1) return;
    const unit = units[0] ?? "";
    const figures = values.map(({ value }) => value).sort((a, b) => b - a);
    const [total = 0, ...parts] = figures;
    const sum = parts.reduce((all, part) => all + part, 0);
    const added = parts.length > 1 && Math.abs(sum - total) < 0.005;
    if (!added && !(parts.length === 1 && PART_OF.test(text))) return;
    parts.forEach((part) => found.add(keyOf(unit, part, total)));
  });
  return found;
}

const CASES = /\bCase ([A-H]|\d{1,2})\b/g;
const namedIn = (text: string): string[] => [
  ...scenariosIn(text),
  ...[...text.matchAll(CASES)].map(([name]) => name),
];

/** Whether two sentences may be put to anyone as saying different things. */
export function pairable(
  sentences: readonly ReportSentence[],
): (a: ReportSentence, b: ReportSentence) => boolean {
  const known = partsAndTotals(sentences);
  const settled = remember(({ text }) => SETTLED.test(text));
  const named = remember(({ text }) => namedIn(text));
  const only = remember(({ text }) => {
    const values = valuesIn(text);
    return values.length === 1 ? values : [];
  });
  return (a, b) => {
    if (settled(a) || settled(b)) return false;
    if (DIFFERENCE.test(a.text) && DIFFERENCE.test(b.text)) return false;
    const limited = LIMITED_TIME.test(a.text);
    if (limited !== LIMITED_TIME.test(b.text)) {
      const [timed, other] = limited ? [a, b] : [b, a];
      if (valuesIn(timed.text).length > 0 || !otherTime(other.text)) return false;
    }
    const [one, other] = [named(a), named(b)];
    if (one.length > 0 && other.length > 0 && !one.some((name) => other.includes(name))) {
      return false;
    }
    const [[left], [right]] = [only(a), only(b)];
    if (left === undefined || right === undefined || unitOf(left) !== unitOf(right)) return true;
    return !known.has(keyOf(unitOf(left), left.value, right.value));
  };
}
