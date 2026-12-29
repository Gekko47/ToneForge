/**
 * One thing given two values in the report's own words (SB-13): in one sentence that names
 * two parts of the report, or in a part that restates the sentence before it. Calendar and
 * working days are read in `twoBases.ts`, hours and days in `timeUnits.ts`.
 */
import { sentencesOf } from "../integrity/notes/sentence";
import type { ReadableText } from "../reportPlace";
import type { ClaimDifference } from "./claim";
import { partsIn, subjectWords, type Stretch } from "./slots";
import {
  basisDropped,
  basisMessage,
  CONVERTS,
  differ,
  OTHER_CASE,
  twoBases,
  valuesIn,
  type Value,
} from "./statedValuesRead";
import { twoTimeUnits } from "./timeUnits";
import { twoBasesApart } from "./twoBases";

/** Where one half of a sentence gives way to the other. */
const TURN =
  /,\s*(?:and\s+|but\s+)?(?:whereas|while|but|yet|and)\s+|;\s*|\s+(?:whereas|while|but|yet|and)\s+/giu;

interface Half {
  readonly value: Value;
  readonly part: Stretch;
  /** What the half is about, its value and part left out. */
  readonly words: Set<string>;
  /** What follows the value and the part: "for the lift" limits the statement. */
  readonly after: Set<string>;
}

function halfOf(text: string, from: number, to: number, value: Value): Half | null {
  const piece = text.slice(from, to);
  const [part, another] = partsIn(piece);
  if (part === undefined || another !== undefined) return null;
  const at = { start: value.start - from, end: value.end - from };
  const bare = [...piece]
    .map((c, i) => ((i >= at.start && i < at.end) || (i >= part.start && i < part.end) ? " " : c))
    .join("");
  const after = piece.slice(Math.max(at.end, part.end));
  return { value, part, words: subjectWords(bare), after: subjectWords(after) };
}

const within = (part: Set<string>, whole: Set<string>): boolean =>
  [...part].every((word) => whole.has(word));

/** "9 days in the analysis and 12 days in the summary." */
function twoPlaces(entry: ReadableText, values: readonly Value[]): ClaimDifference[] {
  const { text } = entry;
  const sentences = sentencesOf(text);
  return sentences.flatMap((sentence, at): ClaimDifference[] => {
    const words = text.slice(sentence.start, sentence.end);
    if (OTHER_CASE.test(words)) return [];
    const inside = values.filter((v) => v.start >= sentence.start && v.end <= sentence.end);
    const [one, two, more] = inside;
    if (one === undefined || two === undefined || more !== undefined) return [];
    if (two.kind !== one.kind) return [];
    const turn = [...text.slice(one.end, two.start).matchAll(TURN)].at(-1);
    if (turn === undefined) return [];
    const cut = one.end + turn.index;
    const first = halfOf(text, sentence.start, cut, one);
    const second = halfOf(text, cut + turn[0].length, sentence.end, two);
    if (first === null || second === null) return [];
    // The second half may leave the subject out, but may not bring in another.
    if (!within(second.words, first.words)) return [];
    // "For the lift" after one value and not the other may limit only that one.
    if (!within(second.after, first.after) || !within(first.after, second.after)) return [];
    const next = sentences[at + 1];
    const following = next === undefined ? "" : text.slice(next.start, next.end);
    const bases = twoBases(one, two);
    if (bases ? CONVERTS.test(`${words} ${following}`) : !differ(one, two)) return [];
    const message = bases
      ? basisMessage(one, two)
      : `The text gives ${one.raw} in ${first.part.words} and ${two.raw} in ${second.part.words}.`;
    const question = bases ? "basis" : "twice";
    return [{ kind: "claim", question, entry, start: two.start, end: two.end, message }];
  });
}

/** Another party's figure, another case or another version: not the same thing restated. */
const ANOTHER =
  /\b(?:claim\w*|alleg\w+|contends?|puts|Defendant|Respondent|his|her|their|if|scenario|alternative\w*|option|revised|earlier|previous\w*|original\w*|without|excluding|before|after|would)\b|\p{Lu}\p{Ll}+['’]s\b/iu;
const NEW_SUBJECT =
  /^\s*,?\s*(?:for|of which|including|excluding|in respect of|relating to|on the)\b/iu;
/** The same money with or without a tax or interest, unless the other side includes it. */
const BEFORE_TAX = /\b(?:excluding|exclusive of|before)\s+(?:VAT|tax|interest)\b/giu;
const WITH_TAX = /\b(?:including|inclusive)\b/iu;
const RATE_AFTER = /^\s*(?:per\b|an?\s+(?:hour|day|week)\b|each\b|\/|[×*]|x\s)/iu;
/** "It is", "this figure", "puts this at": the value before is what is spoken of. */
const REFERS =
  /\b(?:it|this|that)\s+(?:at|as|is|was|figure|amount|total|number|sum|period|appears?|to)\b/iu;
const WHOLE = /\b(?:total\w*|combined)\b/iu;
/** A worked product, "40 hours at £30 per hour, or £1,200", is a total. */
const WORKED = /(?:[×*]|\bper\s+\p{L}+)[^.]{0,20}?(?:,\s*or|=|is)\s*$/iu;
const TIME = new Set(["hour", "day", "week"]);
/** More than twice the smaller is taken for another thing. Uncalibrated. */
const FURTHEST = 2;

/** "The combined cost is £8,400. The closing summary gives £9,400." */
function restated(entry: ReadableText, values: readonly Value[]): ClaimDifference[] {
  const { text } = entry;
  const sentences = sentencesOf(text);
  const plain = (v: Value): boolean =>
    v.kind !== "date" &&
    !RATE_AFTER.test(text.slice(v.end)) &&
    !/[×*]\s*$/u.test(text.slice(0, v.start));
  return sentences.flatMap((sentence, i): ClaimDifference[] => {
    const before = sentences[i - 1];
    if (before === undefined) return [];
    const inside = (span: { start: number; end: number }): Value[] =>
      values.filter((v) => v.start >= span.start && v.end <= span.end && plain(v));
    const here = inside(sentence);
    const [two] = here;
    if (two === undefined) return [];
    const same = (v: Value): boolean => v.kind === two.kind;
    const [one, more] = inside(before).filter(same);
    if (one === undefined || more !== undefined || here.filter(same).length !== 1) return [];
    const said = text.slice(sentence.start, sentence.end);
    const [part] = partsIn(said);
    if (part === undefined) return [];
    // What the sentence says besides the part and its value may bring in nothing new.
    const rest = said.replace(part.words, " ").replace(two.raw, " ");
    const first = text.slice(before.start, before.end);
    const subject = subjectWords(first);
    const own = subjectWords(rest);
    if (!within(own, subject)) return [];
    const linked =
      REFERS.test(said) ||
      own.size > 0 ||
      WHOLE.test(first) ||
      WORKED.test(text.slice(before.start, one.start)) ||
      (TIME.has(two.kind) && TIME.has(one.kind));
    if (!linked) return [];
    const words = text.slice(before.start, sentence.end);
    const untaxed = (stretch: string): string =>
      WITH_TAX.test(words) ? stretch : stretch.replace(BEFORE_TAX, "");
    if (
      ANOTHER.test(untaxed(words.replace(/\bputs\s+(?=this|that|it)/iu, ""))) ||
      NEW_SUBJECT.test(untaxed(text.slice(two.end, sentence.end)))
    )
      return [];
    const next = sentences[i + 1];
    const following = next === undefined ? "" : text.slice(next.start, next.end);
    const bases = twoBases(one, two) || basisDropped(one, two);
    if (bases ? CONVERTS.test(`${words} ${following}`) : !differ(one, two)) return [];
    const [small = 0, large = 0] = [one.figure?.value ?? 0, two.figure?.value ?? 0].sort(
      (a, b) => a - b,
    );
    if (!bases && large > small * FURTHEST) return [];
    const named = part.words.replace(/^./u, (letter) => letter.toUpperCase());
    const message = bases
      ? basisMessage(one, two)
      : `${named} gives ${two.raw}; the sentence before it gives ${one.raw}.`;
    const question = bases ? "basis" : "twice";
    return [{ kind: "claim", question, entry, start: two.start, end: two.end, message }];
  });
}

export function checkStatedElsewhere(entries: readonly ReadableText[]): ClaimDifference[] {
  const within = entries.flatMap((entry) => {
    if (!/\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/iu.test(entry.text))
      return [];
    const values = valuesIn(entry);
    const beside = [...twoPlaces(entry, values), ...restated(entry, values)];
    const apart = twoBasesApart(entry, values).filter(
      ({ start }) => !beside.some((found) => found.start === start),
    );
    return [...beside, ...apart];
  });
  return [...within, ...twoTimeUnits(entries)];
}
