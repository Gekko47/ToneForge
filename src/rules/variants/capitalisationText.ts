/**
 * Text analysis for S2 capitalisation consistency (Batch 24 / R:B2.4).
 *
 * One pass per document collects definition sites, later defined-term
 * occurrences, recurring single-token casing and acronym casing; a structural
 * pass classifies headings by level. Everything here is pure and node-local:
 * the shared tally owns document offsets, exemptions and groups.
 */
import { excludedFromConsistency } from "../protection";
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import {
  afterDefinition,
  findDefinitions,
  matchDefinitionTokens,
  type TermDefinition,
} from "./capitalisationDefinitions";
import { emitPhraseGroups } from "./capitalisationPhrases";
import { companySuffixRanges, STOP_WORDS } from "./capitalisationLexicon";
import { titleRanges } from "./capitalisationTitles";
import type { VariantScannerHitOptions } from "./types";

export const DEFINED_GROUP_PREFIX = "capitalisation:defined:";
export const RECURRING_GROUP_PREFIX = "capitalisation:recurring:";
export const ACRONYM_GROUP_PREFIX = "capitalisation:acronym:";

export type CapitalisationEmit = (
  nodeIndex: number,
  groupKey: string,
  formId: string,
  start: number,
  end: number,
  options?: VariantScannerHitOptions,
) => void;

export interface WordToken {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

const WORD_PATTERN = /[\p{L}][\p{L}'’\-]*/gu;

export interface Range {
  readonly start: number;
  readonly end: number;
}

export function tokenizeWords(text: string): WordToken[] {
  const words: WordToken[] = [];
  for (const match of text.matchAll(WORD_PATTERN)) {
    const start = match.index;
    if (start === undefined) continue;
    words.push({ start, end: start + match[0].length, text: match[0] });
  }
  return words;
}

interface LetterProfile {
  readonly total: number;
  readonly upper: number;
  readonly lower: number;
  readonly firstUpper: boolean;
}

function letterProfile(text: string): LetterProfile {
  let total = 0;
  let upper = 0;
  let lower = 0;
  let firstUpper = false;
  let index = 0;
  while (index < text.length) {
    const code = text.charCodeAt(index);
    index += 1;
    if (code >= 97 && code <= 122) {
      if (total === 0) firstUpper = false;
      total += 1;
      lower += 1;
      continue;
    }
    if (code >= 65 && code <= 90) {
      if (total === 0) firstUpper = true;
      total += 1;
      upper += 1;
      continue;
    }
    if (code <= 127) continue;
    const char = String.fromCharCode(code);
    const lowerChar = char.toLowerCase();
    const upperChar = char.toUpperCase();
    if (lowerChar === upperChar) continue;
    if (total === 0) firstUpper = char === upperChar;
    total += 1;
    if (char === lowerChar) lower += 1;
    else upper += 1;
  }
  return { total, upper, lower, firstUpper };
}

/** Lower, upper, title (each hyphen segment) or mixed casing for one word. */
export function wordCase(token: string): "upper" | "lower" | "title" | "mixed" {
  const all = letterProfile(token);
  if (all.total === 0) return "mixed";
  if (all.upper >= 2 && all.lower === 0) return "upper";
  if (all.lower === all.total) return "lower";
  if (!all.firstUpper || all.upper !== 1) return "mixed";
  const title = token.split("-").every((segment) => {
    const info = letterProfile(segment);
    if (info.total === 0) return true;
    if (info.upper >= 2 && info.lower === 0) return true;
    return info.firstUpper && info.upper === 1;
  });
  return title ? "title" : "mixed";
}

/** Casing pattern of a one- or multi-word defined term. */
export function termCasePattern(text: string): string {
  const tokens = tokenizeWords(text).map((token) => wordCase(token.text));
  if (tokens.length === 0) return "mixed";
  if (tokens.every((form) => form === "lower")) return "lower";
  if (tokens.every((form) => form === "upper")) return "upper";
  if (tokens.every((form) => form === "title")) return "title";
  const [first, ...rest] = tokens;
  if (first === "title" && rest.every((form) => form === "lower")) return "sentence";
  return "mixed";
}

/** True when the token opens a sentence (or a quotation or bracket group). */
export function isSentenceInitial(text: string, start: number): boolean {
  let index = start - 1;
  while (index >= 0) {
    const code = text.charCodeAt(index);
    index -= 1;
    if (code === 32 || (code >= 9 && code <= 13) || code === 160 || code === 0x202f) {
      continue;
    }
    if (code === 34 || code === 39 || code === 0x2018 || code === 0x201c) return true;
    if (code === 40 || code === 91) continue;
    if (code === 0x2019 || code === 0x201d) continue;
    return code === 46 || code === 33 || code === 63;
  }
  return true;
}

function overlaps(ranges: readonly Range[], start: number, end: number): boolean {
  return ranges.some((range) => start < range.end && range.start < end);
}

interface PreparedNode {
  readonly nodeIndex: number;
  readonly text: string;
  readonly ranges: Range[];
  readonly tokens: readonly WordToken[];
}

function prepareNodes(nodes: readonly DocumentNode[]): {
  prepared: PreparedNode[];
  definitions: TermDefinition[];
  definitionsByNode: Map<number, TermDefinition[]>;
} {
  const prepared: PreparedNode[] = [];
  const definitions: TermDefinition[] = [];
  const seen = new Set<string>();
  const definitionsByNode = new Map<number, TermDefinition[]>();
  nodes.forEach((node, nodeIndex) => {
    if (node.type === "heading" || excludedFromConsistency(node)) return;
    const text = node.text ?? "";
    if (text.length === 0) return;
    const sites = findDefinitions(text);
    prepared.push({
      nodeIndex,
      text,
      ranges: sites
        .map((s) => ({ start: s.siteStart, end: s.siteEnd }))
        .concat(titleRanges(text), companySuffixRanges(text)),
      tokens: tokenizeWords(text),
    });
    sites.forEach((site) => {
      if (seen.has(site.normalized)) return;
      seen.add(site.normalized);
      const definition: TermDefinition = {
        ...site,
        nodeIndex,
        words: tokenizeWords(site.term).map((token) => token.text.toLowerCase()),
      };
      definitions.push(definition);
      const bucket = definitionsByNode.get(nodeIndex) ?? [];
      bucket.push(definition);
      definitionsByNode.set(nodeIndex, bucket);
    });
  });
  return { prepared, definitions, definitionsByNode };
}

interface CasingCounts {
  upper: number;
  lower: number;
  title: number;
  theTitle?: boolean;
  theLower?: boolean;
  unlikeWord?: boolean;
}

function tokenMatch(
  nodeIndex: number,
  text: string,
  tokens: readonly WordToken[],
  tokenIndex: number,
  token: WordToken,
  ranges: Range[],
  candidates: readonly TermDefinition[],
  emit: CapitalisationEmit,
): boolean {
  const match = candidates
    .filter((definition) => afterDefinition(nodeIndex, token.start, definition))
    .map((definition) => ({
      definition,
      span: matchDefinitionTokens(text, tokens, tokenIndex, definition),
    }))
    .find((entry) => entry.span !== null);
  if (match === undefined || match.span === null) return false;
  const key = `${DEFINED_GROUP_PREFIX}${match.definition.normalized}`;
  const formId = termCasePattern(text.slice(match.span.start, match.span.end));
  // Beside a defined "Project", "a project" is any project; "the project" is a slip.
  const isGeneral =
    match.definition.words.length === 1 &&
    formId === "lower" &&
    !follows(text, tokens, tokenIndex, /^(?:the|this|that|each|such|said)$/iu);
  // “Higher-risk building” means …: the capital only opens the definition.
  const { term } = match.definition;
  const opensOnly =
    formId === "lower" &&
    // “Tranche 1” is one tranche of several.
    (/\d/u.test(term) ||
      (match.definition.words.length > 1 && term.slice(1) === term.slice(1).toLowerCase()));
  // "Principal Designer" is another role than a defined “designer”.
  const inLongerName =
    match.definition.words.length === 1 &&
    follows(text, tokens, tokenIndex, /^\p{Lu}\p{Ll}+$/u) &&
    !follows(text, tokens, tokenIndex, /^(?:The|This|That|Each|Such|Said)$/u);
  if (isGeneral || opensOnly || inLongerName || inCapitalsRun(text, tokens, tokenIndex))
    return true;
  emit(nodeIndex, key, formId, match.span.start, match.span.end);
  ranges.push({ start: match.span.start, end: match.span.end });
  return true;
}

const BESIDE = /^[ \t\u00a0]+$/u;
/** "the Council for the Regions", where the noun ends a longer name. */
const NAME_LEADS_IN = /\p{Lu}\p{L}+\s(?:of|for|and|to)\sthe\s$/u;
/** "the Phase 2 report", "the Regulations (England)", "the Safety & Health Act". */
const NAME_GOES_ON = /^[ \t\u00a0]*(?:[\d(&/-]|(?:of|and|for)\s+(?:the\s+)?\p{Lu}|\p{Lu})/u;

function follows(
  text: string,
  tokens: readonly WordToken[],
  index: number,
  before: RegExp,
): boolean {
  const previous = tokens[index - 1];
  const token = tokens[index];
  if (previous === undefined || token === undefined || !before.test(previous.text)) return false;
  return BESIDE.test(text.slice(previous.end, token.start));
}

/**
 * Whether a word is a noun that stands alone after "the".
 *
 * The determiner makes "the Board" and "the board" one noun. Without it, or inside a longer
 * name, a capital says nothing: "Building" in "Building Safety Act" is not "the building".
 */
function isTheNoun(text: string, tokens: readonly WordToken[], index: number): boolean {
  const token = tokens[index];
  if (token === undefined || !follows(text, tokens, index, /^the$/iu)) return false;
  const before = text.slice(Math.max(0, token.start - 40), token.start);
  if (/^\p{Lu}/u.test(token.text) && NAME_LEADS_IN.test(before)) return false;
  return !NAME_GOES_ON.test(text.slice(token.end));
}

/** One word of "THE COSTS OF THE ARBITRATION": capitals there are a style, not a spelling. */
function inCapitalsRun(text: string, tokens: readonly WordToken[], index: number): boolean {
  const token = tokens[index];
  if (token === undefined || wordCase(token.text) !== "upper") return false;
  const isBeside = (other: WordToken | undefined): boolean =>
    other !== undefined &&
    wordCase(other.text) === "upper" &&
    /^[\s,;:&'’"“”()-]*$/u.test(
      text.slice(Math.min(other.end, token.end), Math.max(other.start, token.start)),
    );
  return isBeside(tokens[index - 1]) || isBeside(tokens[index + 1]);
}

const ROMAN = /^[ivxlcdm]+$/u;
/** Small words that are also somebody's initials: "about us" is not the US. */
const ALSO_A_WORD =
  /^(?:am|us|it|or|no|in|is|as|at|an|of|on|to|do|go|he|we|me|my|so|if|be|by|up|co|id|pa|out|who|all|may|art|aid|set|act|arc|cat|map|fit|gas|hot|era|pop|rib|sap|tax|war|dr|mr|ms|mrs|st|jr|sr)$/u;
/** In small letters, a long word is a word: "social justice" beside a body called JUSTICE. */
const isPlainWord = (key: string, form: string): boolean =>
  ALSO_A_WORD.test(key) || (form === "lower" && key.length > 4);

function collectTokenGroups(
  prepared: readonly PreparedNode[],
  definitions: readonly TermDefinition[],
  definitionsByNode: ReadonlyMap<number, TermDefinition[]>,
  emit: CapitalisationEmit,
): void {
  const definitionsByFirstWord = new Map<string, TermDefinition[]>();
  definitions.forEach((definition) => {
    const firstWord = definition.words[0];
    if (firstWord === undefined) return;
    const bucket = definitionsByFirstWord.get(firstWord) ?? [];
    bucket.push(definition);
    definitionsByFirstWord.set(firstWord, bucket);
  });
  emitPhraseGroups(
    prepared.map((entry) => ({
      ...entry,
      opensSentence: (start) => isSentenceInitial(entry.text, start),
    })),
    emit,
  );
  const countsByKey = new Map<string, CasingCounts>();

  prepared.forEach(({ nodeIndex, text, ranges, tokens }) => {
    (definitionsByNode.get(nodeIndex) ?? []).forEach((definition) => {
      emit(
        nodeIndex,
        `${DEFINED_GROUP_PREFIX}${definition.normalized}`,
        termCasePattern(definition.term),
        definition.termStart,
        definition.termEnd,
        { skipQuotedExemption: true },
      );
    });
    tokens.forEach((token, tokenIndex) => {
      if (isSentenceInitial(text, token.start)) return;
      if (overlaps(ranges, token.start, token.end)) return;
      const key = token.text.toLowerCase();
      const candidates = definitionsByFirstWord.get(key);
      if (
        candidates !== undefined &&
        tokenMatch(nodeIndex, text, tokens, tokenIndex, token, ranges, candidates, emit)
      ) {
        return;
      }
      if (token.text.length < 2) return;
      if (STOP_WORDS.has(key)) return;
      const formId = wordCase(token.text);
      if (formId === "mixed" || inCapitalsRun(text, tokens, tokenIndex)) return;
      let counts = countsByKey.get(key);
      if (counts === undefined) {
        counts = { upper: 0, lower: 0, title: 0 };
        countsByKey.set(key, counts);
      }
      counts[formId] += 1;
      if (formId !== "upper" && !isPlainWord(key, formId)) counts.unlikeWord = true;
      if (formId === "upper" || !isTheNoun(text, tokens, tokenIndex)) return;
      if (formId === "title") counts.theTitle = true;
      else counts.theLower = true;
    });
  });

  const candidateGroups = new Map<string, string>();
  countsByKey.forEach((counts, key) => {
    // "FINAL" beside many uses of "final" is a word in capitals, not an acronym.
    const other = counts.title + counts.lower;
    const acronym =
      counts.unlikeWord === true && counts.upper >= 2 && counts.upper >= other && !ROMAN.test(key);
    const split = counts.theTitle === true && counts.theLower === true;
    if (!acronym && !split) return;
    candidateGroups.set(key, `${acronym ? ACRONYM_GROUP_PREFIX : RECURRING_GROUP_PREFIX}${key}`);
  });
  if (candidateGroups.size === 0) return;

  prepared.forEach(({ nodeIndex, text, ranges, tokens }) => {
    tokens.forEach((token, tokenIndex) => {
      // Few words are in a group, so that is asked before the slower questions.
      const groupKey = candidateGroups.get(token.text.toLowerCase());
      if (groupKey === undefined || token.text.length < 2) return;
      if (isSentenceInitial(text, token.start)) return;
      if (overlaps(ranges, token.start, token.end)) return;
      const formId = wordCase(token.text);
      if (formId === "mixed" || inCapitalsRun(text, tokens, tokenIndex)) return;
      if (groupKey.startsWith(RECURRING_GROUP_PREFIX) && !isTheNoun(text, tokens, tokenIndex)) {
        return;
      }
      if (groupKey.startsWith(ACRONYM_GROUP_PREFIX) && formId !== "upper") {
        if (isPlainWord(token.text.toLowerCase(), formId)) return;
      }
      emit(nodeIndex, groupKey, formId, token.start, token.end);
    });
  });
}

export function scanCapitalisationText(
  nodes: readonly DocumentNode[],
  emit: CapitalisationEmit,
): void {
  const { prepared, definitions, definitionsByNode } = prepareNodes(nodes);
  collectTokenGroups(prepared, definitions, definitionsByNode, emit);
}
