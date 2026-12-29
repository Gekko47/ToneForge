/**
 * The same number of days, calendar in one sentence of a paragraph and working in another
 * (SB-13). Both sentences must say it of one subject, with one verb, and end there.
 */
import { sentencesOf } from "../integrity/notes/sentence";
import type { ReadableText } from "../reportPlace";
import type { ClaimDifference } from "./claim";
import {
  basisDropped,
  basisMessage,
  CONVERTS,
  OTHER_CASE,
  twoBases,
  type Value,
} from "./statedValuesRead";

/** Two periods that are allowed or required are two periods, not one. */
const ALLOWED = /\b(?:within|notice|deadline|reply|respond\w*|answer\w*)\b/iu;
/** "Shut again" and "a second closure" are another occasion. */
const ANOTHER_TIME = /\b(?:again|another|second|further|next|later|separate)\b/iu;
const COPULA = "was|were|is|are|has been|had been";
const VERB = new RegExp(
  String.raw`\b(?:(${COPULA})(?:\s+(?:therefore|then|also|\p{L}+ly))?(?:\s+(shut|closed|\p{L}+ed))?|(shut|closed|lasted|lasts|took|takes|cost|ran|runs|\p{L}{3,}ed))\b`,
  "iu",
);
/** The same verb in other words. */
const ALIKE: Readonly<Record<string, string>> = { closed: "shut" };

interface Said {
  readonly days: readonly Value[];
  /** The noun phrase before the verb, without its determiner. */
  readonly subject: string;
  /** Empty for a bare "was". */
  readonly verb: string;
  /** "That closure", which points back. */
  readonly points: boolean;
  /** What follows the value: "to paint" and "to wire" are two things. */
  readonly tail: string;
}

function read(text: string, start: number, end: number, values: readonly Value[]): Said | null {
  const days = values.filter((v) => v.kind === "day" && v.start >= start && v.end <= end);
  const [day] = days;
  if (day === undefined) return null;
  const whole = text.slice(start, end);
  const sentence = whole.replace(/^(?:In all|In total|Overall|Therefore|So|Thus),?\s+/iu, "");
  const verb = VERB.exec(sentence);
  if (verb === null) return null;
  const lead = sentence.slice(0, verb.index).trim();
  const word = (verb[2] ?? verb[3] ?? "").toLowerCase();
  const tail = text
    .slice(day.end, end)
    .replace(/\b(?:in all|in total|altogether)\b|[.;\s]+$/giu, "")
    .trim()
    .toLowerCase();
  return {
    days,
    subject: lead.toLowerCase().replace(/^(?:the|this|that|its)\s+/u, ""),
    verb: ALIKE[word] ?? word,
    points: /^(?:this|that)\b/iu.test(lead),
    tail,
  };
}

/** The head noun of "closure of 12 working days": what stands before "of". */
const headOf = (subject: string): string => subject.split(/\s+of\s+/u)[0] ?? subject;

function sameStatement(one: Said, two: Said): boolean {
  if (two.points && headOf(one.subject) === headOf(two.subject)) return true;
  return (
    one.subject !== "" &&
    one.subject === two.subject &&
    one.tail === two.tail &&
    (one.verb === two.verb || one.verb === "" || two.verb === "")
  );
}

export function twoBasesApart(entry: ReadableText, values: readonly Value[]): ClaimDifference[] {
  const { text } = entry;
  const spans = sentencesOf(text);
  const words = spans.map((span) => text.slice(span.start, span.end));
  const said = spans.map((span) => read(text, span.start, span.end, values));
  return said.flatMap((later, i): ClaimDifference[] => {
    if (later === null) return [];
    for (const [j, earlier] of said.slice(0, i).entries()) {
      if (earlier === null || !sameStatement(earlier, later)) continue;
      const both = `${words[j] ?? ""} ${words[i] ?? ""}`;
      if (CONVERTS.test(`${both} ${words[i + 1] ?? ""}`)) continue;
      if (ALLOWED.test(both) || OTHER_CASE.test(both) || ANOTHER_TIME.test(both)) continue;
      for (const two of later.days) {
        const one = earlier.days.find(
          (each) =>
            (each.figure?.value === two.figure?.value && twoBases(each, two)) ||
            basisDropped(each, two),
        );
        if (one === undefined) continue;
        const message = basisMessage(one, two);
        const at = { start: two.start, end: two.end };
        return [{ kind: "claim", question: "basis", entry, ...at, message }];
      }
    }
    return [];
  });
}
