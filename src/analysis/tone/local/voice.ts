/**
 * Whose words a sentence holds.
 *
 * Every check here is about the expert's own voice. Quotations are blanked, and
 * the part of a sentence that reports what somebody else says is marked, so a
 * loaded word in a party's case is never put down to the expert.
 */
import { scanSentences } from "../../structure/sentences";
import type { DocumentStructure, SectionFunction } from "../../structure/types";
import type { TonePlace } from "./types";

type Span = readonly [number, number];

export interface VoiceSentence {
  /** The sentence, with quoted words blanked at the same length. */
  readonly text: string;
  /** The sentence as written. */
  readonly raw: string;
  readonly start: number;
  readonly nodeId: string;
  /** Counts paragraphs of prose through the document. */
  readonly paragraph: number;
  readonly sectionId: string;
  readonly heading: string;
  readonly purpose: SectionFunction;
  /** Parts that report somebody else's words or ask a question. */
  readonly reported: readonly Span[];
}

const VERBS =
  /\b(alleg(?:es?|ed|ing)|claim(?:s|ed|ing)?|contend(?:s|ed|ing)?|argu(?:es?|ed|ing)|assert(?:s|ed|ing)?|maintain(?:s|ed)?|submit(?:s|ted)?|says?|said|states?|stated|believes?|believed|considers?|considered|den(?:y|ies|ied)|insist(?:s|ed)?|complain(?:s|ed)?|describ(?:es?|ed|ing)|call(?:s|ed)|characteris(?:es?|ed)|plead(?:s|ed)?|aver(?:s|red)?|suggest(?:s|ed)?|explain(?:s|ed)?|conclud(?:es?|ed)|opin(?:es?|ed)|writes?|wrote|refer(?:s|red)|accus(?:es?|ed)|criticis(?:es?|ed)|reports?|reported|accept(?:s|ed)|admit(?:s|ted)|conced(?:es?|ed)|thinks?|thought|feels?|felt|puts?|regards?|regarded)\b/gi;

const FIRST_PERSON =
  /(?:\b(?:I|[Ww]e)(?:\s+(?:\w+ly|have|had|would|do|did|not|cannot|also|can|could|must|should|will|am|now|then|still|therefore))*|\b(?:[Mm]y|[Tt]his|[Oo]ur)\s+(?:\w+\s+)?(?:report|section|opinion|view|analysis|assessment|instructions))\s*$/;
/** After these words, "claims" and the like are nouns. */
const NOUN_BEFORE =
  /(?:\b(?:the|an?|this|that|these|those|its|their|his|her|my|our|each|any|no|such|of|for|in|to|some|other|all)|[’']s|s[’'])\s+$/i;
const PASSIVE = /\b(?:is|are|was|were|been|being|be)\s+(?:\w+ly\s+)?$/i;
const PASSIVE_REPORT = /^(?:alleged|said|claimed|contended|argued|asserted|suggested)$/i;
/** After "and", these may be nouns too. */
const OFTEN_NOUNS = /^(?:claims?|states?|reports?|calls?)$/i;
/** Records suggest things; only people contend them. */
const THING_BEFORE =
  /\b(?:records?|results?|evidence|data|tests?|photographs?|programmes?|figures?|documents?|drawings?|analysis|surveys?|measurements?|cores?|diar(?:y|ies)|minutes|facts?|dates?|logs?|table|graph|calculations?|which|that)\s+(?:\w+ly\s+|also\s+|do(?:es)?\s+(?:not\s+)?)?$/i;
/** "The sum claimed is", "the reason stated in": a description, not a report. */
const DESCRIBES = /^(?:is|are|was|were|by|for|in|under|of|at|on|from)\b/i;
const NEEDS_AS = /^(?:describ|call|characteris|refer|regard|put)/i;
/** Where the author takes over again. */
const TAKES_OVER =
  /;|,\s+(?:which|but|although|though|however|yet|and I\b|whereas|in my)|\.\s|\s[–—]\s/;

/** This report's own parts: what they "say" is still the author speaking. */
const OWN_PART = String.raw`\b(?:my\s+(?:report|opinion|conclusion)|the\s+(?:conclusion|summary|executive summary)|section\s+[\d.]*\d\s+of\s+this report)\s+`;
const OWN_SAYS = new RegExp(`${OWN_PART}$`, "i");
const OWN_QUOTE = new RegExp(`${OWN_PART}says(?:\\s+that)?\\s*[,:]?\\s*["“‘']?$`, "i");

const WHOLE =
  /\baccording to\b(?!\s+(?:my|the (?:programme|contract|specification|drawings?)\b))|\b(?:in|on)\s+(?!my\b|our\b)(?:[\w-]+\s+){0,4}?[\w-]*(?:[’']s|s[’']|its|their|his|her)\s+(?:view|opinion|case|submission|account|evidence)\b/i;
const NOUN_REPORT =
  /(?:(?:[’']s|s[’']|\b(?:its|their|his|her|the))\s+(?:\w+\s+)?(?:case|position|argument|contention|complaint|pleading|criticism|view|opinion|account|assertion|suggestion)\s+(?:(?:is|was)\s+that|that)\b|\balleg(?:ed(?:ly)?|ations?)\b|\bwhether\b)/gi;

const REPORTED_HEADING =
  /(?:[’']s|s[’'])\s+(?:pleaded\s+)?(?:case|position|account|views?|evidence|submissions?|allegations?|complaints?|claim|response)\b|\ballegations?\b|\bpleaded case\b/i;

function scopeEnd(text: string, from: number): number {
  const found = TAKES_OVER.exec(text.slice(from));
  return found === null ? text.length : from + found.index;
}

/** "The suggestion that A was B is absurd": the last verb is the author's own verdict. */
function verdictAt(text: string, match: RegExpExecArray): number | undefined {
  if (!/^the\b/i.test(text) || match.index > 4 || !/[^s]\s+that$/i.test(match[0])) return undefined;
  const verbs = [...text.matchAll(/\b(?:is|was|are|were|has|cannot|does|makes)\b/g)];
  return verbs.length < 2 ? undefined : verbs.at(-1)?.index;
}

/** The parts of a sentence that are somebody else's words, or a question. */
export function reportedParts(text: string, heading = ""): Span[] {
  const all: Span[] = [[0, text.length]];
  if (/\?\s*$/.test(text)) return all;
  if (REPORTED_HEADING.test(heading) && !/\b(?:I|my)\b/.test(text)) return all;
  if (WHOLE.test(text))
    return [[0, scopeEnd(text, text.search(WHOLE) === 0 ? text.indexOf(",") + 1 : 0)]];
  const parts: Span[] = [];
  for (const match of text.matchAll(NOUN_REPORT)) {
    const from = match.index + match[0].length;
    parts.push([match.index, verdictAt(text, match) ?? scopeEnd(text, from)]);
  }
  for (const match of text.matchAll(VERBS)) {
    const word = match[1] ?? "";
    const before = text.slice(0, match.index);
    const after = match.index + word.length;
    if (before.trim() === "" || FIRST_PERSON.test(before) || NOUN_BEFORE.test(before)) continue;
    if (word === "says" && OWN_SAYS.test(before)) continue;
    if (THING_BEFORE.test(before)) continue;
    if (OFTEN_NOUNS.test(word) && /\b(?:and|or)\s+$/i.test(before)) continue;
    if (PASSIVE.test(before) && !PASSIVE_REPORT.test(word)) continue;
    if (NEEDS_AS.test(word) && !/\bas\b/.test(text.slice(after))) continue;
    const rest = text.slice(after);
    if (/ed$/i.test(word) && !PASSIVE.test(before) && DESCRIBES.test(rest.trimStart())) continue;
    // "The delay, the Employer says, was blatant" and "..., says the Employer."
    if (
      /^\s*[,.]?\s*$/.test(rest) ||
      /,\s*$/.test(before) ||
      (/^\s*,/.test(rest) && before.includes(","))
    )
      return all;
    parts.push([match.index, scopeEnd(text, after)]);
  }
  return parts;
}

export const isOwn = (sentence: VoiceSentence, at: number): boolean =>
  !sentence.reported.some(([from, to]) => at >= from && at < to);

/** The sentence with everybody else's words blanked too. */
export function ownText(sentence: VoiceSentence): string {
  return sentence.reported.reduce(
    (text, [from, to]) => text.slice(0, from) + "\u00a4".repeat(to - from) + text.slice(to),
    sentence.text,
  );
}

export const wholePlace = (sentence: VoiceSentence, compared = false): TonePlace =>
  placeOf(sentence, 0, sentence.raw.length, compared);

export function placeOf(
  sentence: VoiceSentence,
  from: number,
  to: number,
  compared = false,
): TonePlace {
  return {
    nodeId: sentence.nodeId,
    start: sentence.start + from,
    end: sentence.start + to,
    text: sentence.raw.slice(from, to),
    ...(compared ? { compared } : {}),
  };
}

export interface SectionPurpose {
  readonly id: string;
  readonly heading: string;
  readonly function: SectionFunction;
}

/** Every sentence of the author's prose, in document order. */
export function voiceSentences(
  structure: DocumentStructure,
  purposes: readonly SectionPurpose[],
): VoiceSentence[] {
  const blocks = new Map(structure.blocks.map((block) => [block.nodeId, block]));
  const purposeOf = new Map(purposes.map((section) => [section.id, section]));
  let paragraph = 0;
  return structure.sections.flatMap((section) =>
    section.blockIds.flatMap((id) => {
      const block = blocks.get(id);
      const range = block?.analysisWindowOverlap;
      if (block === undefined || range === null || range === undefined) return [];
      if (!block.eligibility.eligible) return [];
      paragraph += 1;
      const own = block.maskedRanges
        .filter(({ start }) => !OWN_QUOTE.test(block.text.slice(0, start)))
        .reduce(
          (text, { start, end }) =>
            text.slice(0, start) + "\u00a4".repeat(end - start) + text.slice(end),
          block.text,
        );
      const from = range.start - block.documentStart;
      const to = range.end - block.documentStart;
      const at = paragraph;
      return scanSentences(block.text.slice(from, to)).map((span): VoiceSentence => {
        const start = from + span.start;
        const end = from + span.end;
        const text = own.slice(start, end);
        return {
          text,
          raw: block.text.slice(start, end),
          start: block.documentStart + start,
          nodeId: block.nodeId,
          paragraph: at,
          sectionId: section.id,
          heading: section.title,
          purpose: purposeOf.get(section.id)?.function ?? "unknown",
          reported: reportedParts(text, section.title),
        };
      });
    }),
  );
}
