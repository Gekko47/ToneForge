/**
 * Compiled marker classes for measured tone features (Batch 34 / W4.2).
 *
 * Single-word lexicons are `Set<string>` lookups; phrases are indexed once by
 * their first word into `Map<string, readonly (readonly string[])[]>`, so no
 * regex alternation ever runs across the text and no regex is built per token.
 */
import { MARKER_PHRASES } from "./markerPhrases";
import { MARKER_WORDS, ROMAN_NUMERAL_LABELS } from "./markerWords";
import type { WordToken } from "./tokenise";

export const MARKER_CLASS_IDS = [
  "hedges",
  "boosters",
  "modalStrong",
  "modalMedium",
  "modalWeak",
  "probabilityPhrases",
  "confidencePhrases",
  "limitationMarkers",
  "conditionals",
  "contractions",
  "colloquialisms",
  "legalistic",
  "firstPersonSingular",
  "firstPersonPlural",
  "secondPerson",
  "thirdPersonAuthor",
  "reportingVerbs",
  "passiveAuxiliaries",
  "connectiveAdditive",
  "connectiveContrastive",
  "connectiveCausal",
  "connectiveInferential",
  "connectiveConcessive",
  "connectiveSequencing",
  "connectiveSummary",
  "evaluative",
  "intensifiers",
  "stockPhrases",
] as const;

export type MarkerClassId = (typeof MARKER_CLASS_IDS)[number];
export type MarkerCounts = Readonly<Record<MarkerClassId, number>>;
export type MarkerRates = Readonly<Record<MarkerClassId, number>>;

export type TokenPhrase = readonly string[];
export type PhraseIndex = ReadonlyMap<string, readonly TokenPhrase[]>;

export interface MarkerHitSpan {
  readonly start: number;
  readonly end: number;
}

export interface MarkerHit extends MarkerHitSpan {
  readonly classId: MarkerClassId;
  readonly sentenceIndex: number;
  readonly sentenceInitial: boolean;
  /** Lower-cased first word of the match. */
  readonly word: string;
}

export interface MarkerScan {
  readonly counts: MarkerCounts;
  readonly hits: readonly MarkerHit[];
}

export interface MarkerClassDefinition {
  readonly id: MarkerClassId;
  readonly words: ReadonlySet<string>;
  readonly phrases: PhraseIndex;
}

const PHRASE_WORD_SEPARATOR = /\s+/;
const ROMAN_NUMERAL_LABEL_SET: ReadonlySet<string> = new Set(ROMAN_NUMERAL_LABELS);

function compilePhraseIndex(phrases: readonly string[]): PhraseIndex {
  const index = new Map<string, TokenPhrase[]>();
  phrases.forEach((phrase) => {
    const words = phrase.split(PHRASE_WORD_SEPARATOR).filter((word) => word.length > 0);
    const first = words[0];
    if (first === undefined || words.length < 2) return;
    const list = index.get(first) ?? [];
    list.push(words);
    index.set(first, list);
  });
  index.forEach((list) => list.sort((left, right) => right.length - left.length));
  return index;
}

function compileClass(id: MarkerClassId): MarkerClassDefinition {
  const words = MARKER_WORDS[id] ?? [];
  const phrases = MARKER_PHRASES[id] ?? [];
  return {
    id,
    words: new Set(words.map((word) => word.toLowerCase())),
    phrases: compilePhraseIndex(phrases),
  };
}

export const MARKER_CLASSES: Readonly<Record<MarkerClassId, MarkerClassDefinition>> = {
  hedges: compileClass("hedges"),
  boosters: compileClass("boosters"),
  modalStrong: compileClass("modalStrong"),
  modalMedium: compileClass("modalMedium"),
  modalWeak: compileClass("modalWeak"),
  probabilityPhrases: compileClass("probabilityPhrases"),
  confidencePhrases: compileClass("confidencePhrases"),
  limitationMarkers: compileClass("limitationMarkers"),
  conditionals: compileClass("conditionals"),
  contractions: compileClass("contractions"),
  colloquialisms: compileClass("colloquialisms"),
  legalistic: compileClass("legalistic"),
  firstPersonSingular: compileClass("firstPersonSingular"),
  firstPersonPlural: compileClass("firstPersonPlural"),
  secondPerson: compileClass("secondPerson"),
  thirdPersonAuthor: compileClass("thirdPersonAuthor"),
  reportingVerbs: compileClass("reportingVerbs"),
  passiveAuxiliaries: compileClass("passiveAuxiliaries"),
  connectiveAdditive: compileClass("connectiveAdditive"),
  connectiveContrastive: compileClass("connectiveContrastive"),
  connectiveCausal: compileClass("connectiveCausal"),
  connectiveInferential: compileClass("connectiveInferential"),
  connectiveConcessive: compileClass("connectiveConcessive"),
  connectiveSequencing: compileClass("connectiveSequencing"),
  connectiveSummary: compileClass("connectiveSummary"),
  evaluative: compileClass("evaluative"),
  intensifiers: compileClass("intensifiers"),
  stockPhrases: compileClass("stockPhrases"),
};

const CLASS_BITS: ReadonlyMap<MarkerClassId, number> = new Map(
  MARKER_CLASS_IDS.map((id, index) => [id, 1 << index]),
);

interface MarkerPhraseRule {
  readonly classId: MarkerClassId;
  readonly words: TokenPhrase;
  readonly bit: number;
}

function buildWordIndex(): Map<string, MarkerClassId[]> {
  const index = new Map<string, MarkerClassId[]>();
  MARKER_CLASS_IDS.forEach((id) => {
    MARKER_CLASSES[id].words.forEach((word) => {
      const list = index.get(word) ?? [];
      list.push(id);
      index.set(word, list);
    });
  });
  return index;
}

function buildPhraseIndex(): Map<string, MarkerPhraseRule[]> {
  const index = new Map<string, MarkerPhraseRule[]>();
  MARKER_CLASS_IDS.forEach((classId) => {
    const bit = CLASS_BITS.get(classId) ?? 0;
    const phrases = MARKER_CLASSES[classId]?.phrases;
    phrases?.forEach((phraseList, first) => {
      phraseList.forEach((words) => {
        const list = index.get(first) ?? [];
        list.push({ classId, words, bit });
        index.set(first, list);
      });
    });
  });
  index.forEach((rules) => rules.sort((left, right) => right.words.length - left.words.length));
  return index;
}

const WORD_INDEX: ReadonlyMap<string, readonly MarkerClassId[]> = buildWordIndex();
const PHRASE_INDEX: ReadonlyMap<string, readonly MarkerPhraseRule[]> = buildPhraseIndex();

/** True when `tokens` from `start` match `words` contiguously in one sentence. */
export function matchesTokenPhrase(
  tokens: readonly WordToken[],
  start: number,
  words: TokenPhrase,
): boolean {
  const first = tokens[start];
  if (first === undefined || start + words.length > tokens.length) return false;
  const expectedFirst = words[0];
  if (expectedFirst === undefined || first.lower !== expectedFirst) return false;
  let offset = 1;
  while (offset < words.length) {
    const token = tokens[start + offset];
    const expected = words[offset];
    if (token === undefined || expected === undefined) return false;
    if (token.sentenceIndex !== first.sentenceIndex || token.lower !== expected) return false;
    offset += 1;
  }
  return true;
}

function emptyCounts(): Record<MarkerClassId, number> {
  const counts = {} as Record<MarkerClassId, number>;
  MARKER_CLASS_IDS.forEach((id) => {
    counts[id] = 0;
  });
  return counts;
}

function isCriticalPath(tokens: readonly WordToken[], index: number): boolean {
  const token = tokens[index];
  const next = tokens[index + 1];
  return (
    token !== undefined &&
    next !== undefined &&
    next.lower === "path" &&
    next.sentenceIndex === token.sentenceIndex
  );
}

/** `I` after a Roman-numeral label such as `Part I` is not a pronoun. */
function isRomanNumeralI(tokens: readonly WordToken[], index: number): boolean {
  const token = tokens[index];
  if (token === undefined || token.lower !== "i") return false;
  const previous = tokens[index - 1];
  return (
    previous !== undefined &&
    previous.sentenceIndex === token.sentenceIndex &&
    ROMAN_NUMERAL_LABEL_SET.has(previous.lower)
  );
}

/** Scan every marker class once, exposing full counts and hit spans. */
export function scanMarkers(tokens: readonly WordToken[]): MarkerScan {
  const counts = emptyCounts();
  const hits: MarkerHit[] = [];
  let index = 0;
  while (index < tokens.length) {
    const token = tokens[index];
    if (token === undefined) {
      index += 1;
      continue;
    }
    const previous = tokens[index - 1];
    const sentenceInitial =
      token.sentenceIndex >= 0 &&
      (previous === undefined || previous.sentenceIndex !== token.sentenceIndex);
    let matchedBits = 0;
    const rules = PHRASE_INDEX.get(token.lower);
    if (rules !== undefined) {
      rules.forEach((rule) => {
        if ((matchedBits & rule.bit) !== 0) return;
        if (!matchesTokenPhrase(tokens, index, rule.words)) return;
        matchedBits |= rule.bit;
        const last = tokens[index + rule.words.length - 1];
        if (last === undefined) return;
        counts[rule.classId] += 1;
        hits.push({
          classId: rule.classId,
          start: token.start,
          end: last.end,
          sentenceIndex: token.sentenceIndex,
          sentenceInitial,
          word: token.lower,
        });
      });
    }
    const classes = WORD_INDEX.get(token.lower);
    if (classes !== undefined) {
      classes.forEach((classId) => {
        if ((matchedBits & (CLASS_BITS.get(classId) ?? 0)) !== 0) return;
        if (
          classId === "evaluative" &&
          token.lower === "critical" &&
          isCriticalPath(tokens, index)
        ) {
          return;
        }
        if (classId === "firstPersonSingular" && isRomanNumeralI(tokens, index)) return;
        counts[classId] += 1;
        hits.push({
          classId,
          start: token.start,
          end: token.end,
          sentenceIndex: token.sentenceIndex,
          sentenceInitial,
          word: token.lower,
        });
      });
    }
    index += 1;
  }
  return { counts, hits };
}

/** Count every marker class over the token stream in one linear pass. */
export function countMarkers(tokens: readonly WordToken[]): MarkerCounts {
  return scanMarkers(tokens).counts;
}
