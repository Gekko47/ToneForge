/**
 * Measured tone features (Batch 34 / W4.2).
 *
 * `computeFeatures` is synchronous, linear in text size and allocation-light:
 * one token pass feeds every marker class, sentence statistic, passive
 * candidate, acronym count, opener repetition, paragraph word count and
 * `toneAvoid` hit. Masked quotation ranges are skipped before any counting.
 * No regex is constructed inside the per-token or per-sentence helpers.
 */
import { scanSentences, type SentenceSpan } from "../../structure/sentences";
import type { OffsetRange } from "../../structure/types";
import { LONG_SENTENCE_WORDS, RATE_PER_100_WORDS } from "../constants";
import { CONNECTIVE_CLASS_IDS } from "./featureLexicons";
import {
  countAcronyms,
  countParentheticals,
  countSubordination,
  detectToneAvoidHits,
  paragraphWordCounts,
  summariseSentences,
  type RepeatedOpener,
  type ToneAvoidHit,
} from "./featureScans";
import {
  countMarkers,
  MARKER_CLASS_IDS,
  type MarkerClassId,
  type MarkerCounts,
  type MarkerRates,
} from "./markers";
import { summarisePassive } from "./passive";
import { normalizeMaskedRanges, tokenise } from "./tokenise";

export type { RepeatedOpener, ToneAvoidHit } from "./featureScans";

export interface ToneFeatureOptions {
  /** Shared sentence spans; defaults to `scanSentences(text)` when omitted. */
  readonly sentences?: readonly SentenceSpan[];
  /** Profile words or phrases the author avoids, matched case-insensitively. */
  readonly toneAvoid?: readonly string[];
}

export interface FeatureVector {
  readonly wordCount: number;
  readonly sentenceCount: number;
  readonly sentenceWordMedian: number;
  readonly sentenceWordP90: number;
  readonly longSentenceCount: number;
  readonly longSentenceBoundWords: number;
  readonly parentheticalCount: number;
  readonly parentheticalRate: number;
  readonly subordinationCount: number;
  readonly subordinationRate: number;
  readonly passiveCandidateCount: number;
  readonly passiveCandidateRate: number;
  readonly agentlessPassiveCount: number;
  readonly agentlessPassiveRate: number;
  readonly acronymCount: number;
  readonly acronymRate: number;
  readonly openerRepetitionCount: number;
  readonly repeatedOpeners: readonly RepeatedOpener[];
  readonly paragraphCount: number;
  readonly paragraphWordCounts: readonly number[];
  readonly averageParagraphWords: number;
  readonly maxParagraphWords: number;
  readonly markers: MarkerCounts;
  readonly markerRates: MarkerRates;
  readonly connectiveCount: number;
  readonly connectiveRate: number;
  readonly toneAvoidCount: number;
  readonly toneAvoidRate: number;
  readonly toneAvoidHits: readonly ToneAvoidHit[];
}

function per100(count: number, wordCount: number): number {
  return wordCount === 0 ? 0 : (count / wordCount) * RATE_PER_100_WORDS;
}

function rateMarkers(counts: MarkerCounts, wordCount: number): MarkerRates {
  const rates = {} as Record<MarkerClassId, number>;
  MARKER_CLASS_IDS.forEach((id) => {
    rates[id] = per100(counts[id], wordCount);
  });
  return rates;
}

/** Compute every measured tone feature for `text` in one synchronous call. */
export function computeFeatures(
  text: string,
  maskedRanges: readonly OffsetRange[] = [],
  options: ToneFeatureOptions = {},
): FeatureVector {
  const sentences = options.sentences ?? scanSentences(text);
  const tokens = tokenise(text, sentences, maskedRanges);
  const masks = normalizeMaskedRanges(text, maskedRanges);
  const wordCount = tokens.length;
  const sentenceSummary = summariseSentences(tokens);
  const markers = countMarkers(tokens);
  const passive = summarisePassive(tokens);
  const acronymCount = countAcronyms(tokens);
  const parentheticalCount = countParentheticals(text, masks);
  const subordinationCount = countSubordination(tokens);
  const paragraphCounts = paragraphWordCounts(text, tokens);
  const toneAvoidHits = detectToneAvoidHits(tokens, options.toneAvoid ?? []);
  const connectiveCount = CONNECTIVE_CLASS_IDS.reduce((total, id) => total + markers[id], 0);
  const paragraphWords = paragraphCounts.reduce((total, count) => total + count, 0);
  const paragraphCount = paragraphCounts.length;
  return {
    wordCount,
    sentenceCount: sentenceSummary.count,
    sentenceWordMedian: sentenceSummary.medianWords,
    sentenceWordP90: sentenceSummary.p90Words,
    longSentenceCount: sentenceSummary.longSentenceCount,
    longSentenceBoundWords: LONG_SENTENCE_WORDS,
    parentheticalCount,
    parentheticalRate: per100(parentheticalCount, wordCount),
    subordinationCount,
    subordinationRate: per100(subordinationCount, wordCount),
    passiveCandidateCount: passive.candidateCount,
    passiveCandidateRate: per100(passive.candidateCount, wordCount),
    agentlessPassiveCount: passive.agentlessCount,
    agentlessPassiveRate: per100(passive.agentlessCount, wordCount),
    acronymCount,
    acronymRate: per100(acronymCount, wordCount),
    openerRepetitionCount: sentenceSummary.openerRepetitionCount,
    repeatedOpeners: sentenceSummary.repeatedOpeners,
    paragraphCount,
    paragraphWordCounts: paragraphCounts,
    averageParagraphWords: paragraphCount === 0 ? 0 : paragraphWords / paragraphCount,
    maxParagraphWords: paragraphCounts.reduce((max, count) => (count > max ? count : max), 0),
    markers,
    markerRates: rateMarkers(markers, wordCount),
    connectiveCount,
    connectiveRate: per100(connectiveCount, wordCount),
    toneAvoidCount: toneAvoidHits.length,
    toneAvoidRate: per100(toneAvoidHits.length, wordCount),
    toneAvoidHits,
  };
}
