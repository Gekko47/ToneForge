/**
 * Passive-candidate detection for measured tone features (Batch 34 / W4.2).
 *
 * A candidate is a `be` auxiliary followed (allowing up to two adverbs or
 * negation words) by a participle from a closed irregular list or the `-ed`
 * heuristic. It is agentless when no `by` token appears later in the same
 * sentence. No regex runs here.
 */
import {
  IRREGULAR_PARTICIPLES,
  NON_PARTICIPLE_ED,
  PASSIVE_AUXILIARIES,
  PASSIVE_INTERVENING,
} from "./featureLexicons";
import type { WordToken } from "./tokenise";

export interface PassiveSpan {
  readonly start: number;
  readonly end: number;
}

export interface PassiveSummary {
  readonly candidateCount: number;
  readonly agentlessCount: number;
  /** Span from the auxiliary start through the participle end per candidate. */
  readonly spans: readonly PassiveSpan[];
  /** Sentences with at least one passive candidate, counted from tokens. */
  readonly candidateSentenceCount: number;
}

function isParticiple(word: string): boolean {
  if (IRREGULAR_PARTICIPLES.has(word)) return true;
  if (word.length < 4 || !word.endsWith("ed")) return false;
  return !NON_PARTICIPLE_ED.has(word);
}

function isPassiveIntervening(word: string): boolean {
  if (PASSIVE_INTERVENING.has(word)) return true;
  return word.length > 2 && word.endsWith("ly");
}

function findParticiple(tokens: readonly WordToken[], auxiliaryIndex: number): number {
  const auxiliary = tokens[auxiliaryIndex];
  if (auxiliary === undefined) return -1;
  let cursor = auxiliaryIndex + 1;
  let skipped = 0;
  while (cursor < tokens.length && skipped <= 2) {
    const token = tokens[cursor];
    if (token === undefined || token.sentenceIndex !== auxiliary.sentenceIndex) return -1;
    if (isParticiple(token.lower)) return cursor;
    if (!isPassiveIntervening(token.lower)) return -1;
    cursor += 1;
    skipped += 1;
  }
  return -1;
}

/** For each token, the index of the next `by` in the same sentence, or `-1`. */
function buildNextBy(tokens: readonly WordToken[]): number[] {
  const nextBy = new Array<number>(tokens.length).fill(-1);
  let nextByIndex = -1;
  let sentence = Number.NaN;
  let index = tokens.length - 1;
  while (index >= 0) {
    const token = tokens[index];
    if (token === undefined) {
      index -= 1;
      continue;
    }
    if (token.sentenceIndex !== sentence || token.sentenceIndex === -1) {
      sentence = token.sentenceIndex;
      nextByIndex = -1;
    }
    nextBy[index] = nextByIndex;
    if (token.lower === "by") nextByIndex = index;
    index -= 1;
  }
  return nextBy;
}

export function summarisePassive(tokens: readonly WordToken[]): PassiveSummary {
  const nextBy = buildNextBy(tokens);
  const spans: PassiveSpan[] = [];
  const candidateSentences = new Set<number>();
  let candidateCount = 0;
  let agentlessCount = 0;
  let index = 0;
  while (index < tokens.length) {
    const token = tokens[index];
    if (token !== undefined && PASSIVE_AUXILIARIES.has(token.lower)) {
      const participleIndex = findParticiple(tokens, index);
      if (participleIndex >= 0) {
        candidateCount += 1;
        if ((nextBy[participleIndex] ?? -1) === -1) agentlessCount += 1;
        const participle = tokens[participleIndex];
        if (participle !== undefined) spans.push({ start: token.start, end: participle.end });
        if (token.sentenceIndex >= 0) candidateSentences.add(token.sentenceIndex);
      }
    }
    index += 1;
  }
  return {
    candidateCount,
    agentlessCount,
    spans,
    candidateSentenceCount: candidateSentences.size,
  };
}
