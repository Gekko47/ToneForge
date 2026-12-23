/**
 * Scan helpers for measured tone features (Batch 34 / W4.2).
 *
 * Sentence statistics, parentheticals, subordination, acronyms, paragraph word
 * counts and `toneAvoid` hits are separated from `features.ts` to keep every
 * new module within the repository's 300-line target. Every helper is linear
 * and builds no regex per token or sentence.
 */
import type { SentenceSpan } from "../../structure/sentences";
import { LONG_SENTENCE_WORDS } from "../constants";
import { SUBORDINATION_MARKERS } from "./featureLexicons";
import { matchesTokenPhrase } from "./markers";
import type { NormalizedOffsetRange, WordToken } from "./tokenise";

export interface ToneAvoidHit {
  readonly term: string;
  readonly start: number;
  readonly end: number;
}

export interface RepeatedOpener {
  readonly opener: string;
  readonly count: number;
}

export interface TokenSpan {
  readonly start: number;
  readonly end: number;
}

export interface SentenceSummary {
  readonly count: number;
  readonly lengthOrder: readonly number[];
  readonly medianWords: number;
  readonly p90Words: number;
  readonly longSentenceCount: number;
  readonly openerRepetitionCount: number;
  readonly repeatedOpeners: readonly RepeatedOpener[];
}

const TERM_SPLIT = /[^a-z0-9']+/;
const APOSTROPHE_GLOBAL = /\u2019/g;

function compareStrings(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function medianOf(sorted: readonly number[]): number {
  if (sorted.length === 0) return 0;
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle] ?? 0;
  return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

/** Nearest-rank 90th percentile over an ascending list. */
function p90Of(sorted: readonly number[]): number {
  if (sorted.length === 0) return 0;
  const rank = Math.ceil(sorted.length * 0.9) - 1;
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank))] ?? 0;
}

export function summariseSentences(tokens: readonly WordToken[]): SentenceSummary {
  const wordsBySentence: number[] = [];
  const firstWordBySentence = new Map<number, string>();
  tokens.forEach((token) => {
    if (token.sentenceIndex < 0) return;
    wordsBySentence[token.sentenceIndex] = (wordsBySentence[token.sentenceIndex] ?? 0) + 1;
    if (!firstWordBySentence.has(token.sentenceIndex)) {
      firstWordBySentence.set(token.sentenceIndex, token.lower);
    }
  });
  const lengthOrder = wordsBySentence.filter(
    (count): count is number => typeof count === "number" && count > 0,
  );
  const sortedCounts = [...lengthOrder].sort((left, right) => left - right);
  const openerCounts = new Map<string, number>();
  firstWordBySentence.forEach((opener) => {
    openerCounts.set(opener, (openerCounts.get(opener) ?? 0) + 1);
  });
  const repeatedOpeners: RepeatedOpener[] = [];
  let openerRepetitionCount = 0;
  openerCounts.forEach((count, opener) => {
    if (count <= 1) return;
    repeatedOpeners.push({ opener, count });
    openerRepetitionCount += count - 1;
  });
  repeatedOpeners.sort(
    (left, right) => right.count - left.count || compareStrings(left.opener, right.opener),
  );
  return {
    count: sortedCounts.length,
    lengthOrder,
    medianWords: medianOf(sortedCounts),
    p90Words: p90Of(sortedCounts),
    longSentenceCount: sortedCounts.filter((count) => count > LONG_SENTENCE_WORDS).length,
    openerRepetitionCount,
    repeatedOpeners,
  };
}

export function countParentheticals(text: string, masks: readonly NormalizedOffsetRange[]): number {
  let maskCursor = 0;
  let depth = 0;
  let pairs = 0;
  let index = 0;
  while (index < text.length) {
    while (maskCursor < masks.length && (masks[maskCursor]?.end ?? 0) <= index) {
      maskCursor += 1;
    }
    const mask = masks[maskCursor];
    if (mask !== undefined && mask.start <= index && index < mask.end) {
      index = mask.end;
      continue;
    }
    const code = text.charCodeAt(index);
    if (code === 40) {
      depth += 1;
    } else if (code === 41 && depth > 0) {
      depth -= 1;
      pairs += 1;
    }
    index += 1;
  }
  return pairs;
}

export function countSubordination(tokens: readonly WordToken[]): number {
  let count = 0;
  tokens.forEach((token) => {
    if (SUBORDINATION_MARKERS.has(token.lower)) count += 1;
  });
  return count;
}

function isAcronymSurface(text: string): boolean {
  if (text.length < 2 || text.length > 6) return false;
  let index = 0;
  while (index < text.length) {
    const code = text.charCodeAt(index);
    if (code < 65 || code > 90) return false;
    index += 1;
  }
  return true;
}

/** Acronym token spans, in document order. */
export function acronymSpans(tokens: readonly WordToken[]): TokenSpan[] {
  const spans: TokenSpan[] = [];
  tokens.forEach((token) => {
    if (isAcronymSurface(token.text)) spans.push({ start: token.start, end: token.end });
  });
  return spans;
}

export function countAcronyms(tokens: readonly WordToken[]): number {
  return acronymSpans(tokens).length;
}

interface ParagraphRange {
  readonly start: number;
  readonly end: number;
}

function paragraphRanges(text: string): ParagraphRange[] {
  const ranges: ParagraphRange[] = [];
  let start = 0;
  let index = 0;
  while (index < text.length) {
    const code = text.charCodeAt(index);
    if (code !== 10 && code !== 13) {
      index += 1;
      continue;
    }
    if (index > start) ranges.push({ start, end: index });
    while (index < text.length) {
      const next = text.charCodeAt(index);
      if (next !== 10 && next !== 13) break;
      index += 1;
    }
    start = index;
  }
  if (index > start) ranges.push({ start, end: index });
  return ranges;
}

export function paragraphWordCounts(text: string, tokens: readonly WordToken[]): number[] {
  const ranges = paragraphRanges(text);
  const counts = ranges.map(() => 0);
  let rangeCursor = 0;
  tokens.forEach((token) => {
    while (rangeCursor < ranges.length && (ranges[rangeCursor]?.end ?? 0) <= token.start) {
      rangeCursor += 1;
    }
    const range = ranges[rangeCursor];
    if (range !== undefined && range.start <= token.start && token.start < range.end) {
      counts[rangeCursor] = (counts[rangeCursor] ?? 0) + 1;
    }
  });
  return counts.filter((count) => count > 0);
}

interface AvoidRule {
  readonly term: string;
  readonly words: readonly string[];
}

function normalizeTerm(term: string): readonly string[] {
  return term
    .trim()
    .toLowerCase()
    .replace(APOSTROPHE_GLOBAL, "'")
    .split(TERM_SPLIT)
    .filter((part) => part.length > 0);
}

function buildAvoidIndex(terms: readonly string[]): Map<string, AvoidRule[]> {
  const index = new Map<string, AvoidRule[]>();
  terms.forEach((rawTerm) => {
    const term = rawTerm.trim();
    if (term.length === 0) return;
    const words = normalizeTerm(term);
    const first = words[0];
    if (first === undefined) return;
    const list = index.get(first) ?? [];
    list.push({ term, words });
    index.set(first, list);
  });
  return index;
}

export function detectToneAvoidHits(
  tokens: readonly WordToken[],
  terms: readonly string[],
): ToneAvoidHit[] {
  if (terms.length === 0 || tokens.length === 0) return [];
  const index = buildAvoidIndex(terms);
  const hits: ToneAvoidHit[] = [];
  tokens.forEach((token, tokenIndex) => {
    const rules = index.get(token.lower);
    if (rules === undefined) return;
    rules.forEach((rule) => {
      if (!matchesTokenPhrase(tokens, tokenIndex, rule.words)) return;
      const last = tokens[tokenIndex + rule.words.length - 1];
      if (last === undefined) return;
      hits.push({ term: rule.term, start: token.start, end: last.end });
    });
  });
  hits.sort(
    (left, right) =>
      left.start - right.start || left.end - right.end || compareStrings(left.term, right.term),
  );
  return hits;
}

const QUESTION_CLOSING = new Set(["'", '"', "\u2019", "\u201d", ")", "]", "}", "\u00bb"]);

function isWhitespaceCode(code: number): boolean {
  return code <= 32 || code === 160 || code === 8239;
}

function questionTerminatorPosition(text: string, start: number, end: number): number {
  let index = end - 1;
  while (index >= start) {
    const code = text.charCodeAt(index);
    if (isWhitespaceCode(code) || QUESTION_CLOSING.has(text.charAt(index))) {
      index -= 1;
      continue;
    }
    break;
  }
  return index >= start && text.charAt(index) === "?" ? index : -1;
}

/** Count sentences ending with an unmasked question mark. */
export function countQuestionSentences(
  text: string,
  sentences: readonly SentenceSpan[],
  masks: readonly NormalizedOffsetRange[],
  presentSentences: ReadonlySet<number>,
): number {
  let count = 0;
  let maskCursor = 0;
  sentences.forEach((span) => {
    if (!presentSentences.has(span.index)) return;
    const position = questionTerminatorPosition(text, span.start, span.end);
    if (position < 0) return;
    while (maskCursor < masks.length && (masks[maskCursor]?.end ?? 0) <= position) {
      maskCursor += 1;
    }
    const mask = masks[maskCursor];
    if (mask !== undefined && mask.start <= position && position < mask.end) return;
    count += 1;
  });
  return count;
}
