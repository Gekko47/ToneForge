/**
 * A figure said to hold in every case, and another figure given for a named one. Read from
 * the words alone, so nothing is asked.
 */
import type { ArgumentFinding } from "../contracts/argument";
import { quotedValues, type Quoted } from "../verification/valueReparse";
import { findingKey, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { mayConflict } from "./denial";
import { isCell, isPartyAccount, placeOf, type ReportSentence } from "./sentences";

const CASE_NOUN = "(?:case|scenario|basis|bases|view|approach|assumption|programme)s?";
/** A quantifier with a case noun: "on either basis", "whichever programme is used". */
const EVERY_CASE = new RegExp(
  String.raw`(?:\b(?:in|on|under|upon) )?\b(?:any|every|all|both|either|whichever|whatever|regardless of which)(?: of the)? (?:[\w-]+ )??${CASE_NOUN}\b(?: (?:is|are) (?:taken|preferred|used|adopted|chosen))?(?: of [^,.;]{1,30})?`,
  "i",
);
/** At the head of a sentence this only joins it to the one before. */
const CONNECTS = /^\s*(?:and |but |however,? )?in any event\b/i;
/** "In the night-work case", "Scenario B". "In the present case" is the matter itself. */
const NAMED_CASE = new RegExp(
  String.raw`\b(?:[Ii]n|[Uu]nder|[Oo]n) the (?!(?:present|current|instant|same|main|first|latter|former|other|whole|general)\b)[\w-]+(?: [\w-]+)? ${CASE_NOUN}\b|(?:\b(?:[Ii]n|[Uu]nder|[Oo]n) )?\b(?:Case|Scenario|Option) (?:[A-H]|\d{1,2})\b`,
);
/** A limit on a figure, or a figure that is not exact. */
const BOUNDED =
  /\b(?:at least|at most|up to|more than|less than|over|about|approximately|around|minimum|maximum|no (?:more|less|fewer))\b/i;

const SAME_VERB: Readonly<Record<string, string>> = {
  took: "take",
  taken: "take",
  is: "be",
  was: "be",
  are: "be",
  were: "be",
};
const SAYS_NOTHING = /^(?:the|a|an|would|will|could|might|have|has|had)$/;

/**
 * What a sentence measures: its words without the case it names, its figure and its tense.
 * Two sentences measure one thing only where these are the same.
 */
function measured(text: string): { frame: string; value: Quoted } | undefined {
  const rest = text.replace(EVERY_CASE, "").replace(NAMED_CASE, "");
  const [value, ...more] = quotedValues(rest);
  if (value === undefined || more.length > 0 || value.kind === "date") return undefined;
  if (BOUNDED.test(rest)) return undefined;
  const words = rest
    .replace(value.raw, " # ")
    .toLowerCase()
    .replace(/\bin any event\b/g, "")
    .match(/[a-z#-]+/g);
  const frame = (words ?? [])
    .filter((word) => !SAYS_NOTHING.test(word))
    .map((word) => SAME_VERB[word] ?? word.replace(/(?<=\w{3})(?:ed|s)$/, ""));
  return { frame: frame.join(" "), value };
}

const holdsAlways = ({ text }: ReportSentence): boolean =>
  !CONNECTS.test(text) && (EVERY_CASE.test(text) || /\bin any event\b/i.test(text));

function contradicts(general: ReportSentence, named: ReportSentence): boolean {
  if (named === general || named.sectionId !== general.sectionId) return false;
  if (holdsAlways(named) || !NAMED_CASE.test(named.text)) return false;
  const [every, one] = [measured(general.text), measured(named.text)];
  if (every === undefined || one === undefined || every.frame !== one.frame) return false;
  return every.value.unit === one.value.unit && every.value.value !== one.value.value;
}

export function planGenerality(
  input: ArgumentInput,
  questions: readonly ReportSentence[],
): ArgumentCheckPlan {
  const usable = mayConflict(input, questions).filter(
    (sentence) => !isPartyAccount(sentence) && !isCell(sentence),
  );
  return {
    tasks: [],
    read: () =>
      usable.filter(holdsAlways).flatMap((general): ArgumentFinding[] => {
        const named = usable.find((other) => contradicts(general, other));
        if (named === undefined) return [];
        return [
          {
            key: findingKey("denial", general.text, named.text),
            check: "denial",
            readFrom: "words",
            priority: "high",
            headline: "Does this figure hold in that case too?",
            summary:
              "One sentence gives a figure for every case. Another gives a different one for a named case.",
            whyItMatters: "A result said to hold in every case must hold in each one.",
            places: [placeOf(general), placeOf(named)],
          },
        ];
      }),
  };
}
