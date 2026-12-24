/**
 * Measured tone features (Batch 34 / W4.2; Batch 35 / W4.3 token pass).
 *
 * `computeFeatures` is synchronous, linear in text size and allocation-light:
 * one token pass feeds every marker class, sentence statistic, passive
 * candidate, acronym span, opener repetition, paragraph word count and
 * `toneAvoid` hit. Masked quotation ranges are skipped before any counting.
 * Derived hit classes are filtered from the full hit lists before the
 * per-class span cap. No regex is constructed inside the per-token or
 * per-sentence helpers.
 */
import { scanSentences, type SentenceSpan } from "../../structure/sentences";
import type { OffsetRange } from "../../structure/types";
import { LONG_SENTENCE_WORDS, RATE_PER_100_WORDS, TONE_HIT_SPAN_CAP } from "../constants";
import { HEDGE_EXCLUDED, HEDGE_MODALS } from "./bands";
import { CONNECTIVE_CLASS_IDS } from "./featureLexicons";
import { acronymSpans } from "./acronyms";
import {
  countParentheticals,
  countQuestionSentences,
  countSubordination,
  detectToneAvoidHits,
  paragraphWordCounts,
  summariseSentences,
  type RepeatedOpener,
  type TokenSpan,
  type ToneAvoidHit,
} from "./featureScans";
import {
  MARKER_CLASS_IDS,
  scanMarkers,
  type MarkerClassId,
  type MarkerCounts,
  type MarkerHit,
  type MarkerRates,
} from "./markers";
import { summarisePassive } from "./passive";
import { normalizeMaskedRanges, tokenise } from "./tokenise";

export type { RepeatedOpener, ToneAvoidHit } from "./featureScans";

export type HitClass =
  MarkerClassId | "acronym" | "passive" | "toneAvoid" | "hedgeSignal" | "connectiveOpening";

export interface HitSpan {
  readonly start: number;
  readonly end: number;
}

export type HitSpans = Partial<Record<HitClass, readonly HitSpan[]>>;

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
  readonly sentenceLengths: readonly number[];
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
  readonly passiveSentences: number;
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
  readonly conditionalSentences: number;
  readonly hedgeSignalCount: number;
  readonly hedgeSentences: number;
  readonly qualifiedSentences: number;
  readonly questionSentences: number;
  readonly connectiveOpeningSentences: number;
  readonly toneAvoidCount: number;
  readonly toneAvoidRate: number;
  readonly toneAvoidHits: readonly ToneAvoidHit[];
  readonly hits: HitSpans;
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

const CONNECTIVE_CLASS_SET: ReadonlySet<MarkerClassId> = new Set(CONNECTIVE_CLASS_IDS);

function compareSpans(left: TokenSpan, right: TokenSpan): number {
  return left.start - right.start || left.end - right.end;
}

function uniqueSortedSpans(spans: readonly TokenSpan[]): HitSpan[] {
  const sorted = spans.map((span) => ({ start: span.start, end: span.end })).sort(compareSpans);
  const unique: HitSpan[] = [];
  sorted.forEach((span) => {
    const last = unique[unique.length - 1];
    if (last === undefined || last.start !== span.start || last.end !== span.end) {
      unique.push(span);
    }
  });
  return unique;
}

function cappedSpans(spans: readonly TokenSpan[]): HitSpan[] {
  return uniqueSortedSpans(spans).slice(0, TONE_HIT_SPAN_CAP);
}

function isHedgeSignalHit(hit: MarkerHit): boolean {
  if (hit.classId === "hedges") return !HEDGE_EXCLUDED.has(hit.word);
  return hit.classId === "modalWeak" && HEDGE_MODALS.has(hit.word);
}

function sentenceIds(hits: readonly MarkerHit[]): Set<number> {
  const ids = new Set<number>();
  hits.forEach((hit) => {
    if (hit.sentenceIndex >= 0) ids.add(hit.sentenceIndex);
  });
  return ids;
}

function buildHits(
  markerHits: readonly MarkerHit[],
  acronymTokens: readonly TokenSpan[],
  passiveSpans: readonly TokenSpan[],
  toneAvoidHits: readonly ToneAvoidHit[],
  hedgeHits: readonly MarkerHit[],
  openingHits: readonly MarkerHit[],
): HitSpans {
  const hits: HitSpans = {};
  MARKER_CLASS_IDS.forEach((classId) => {
    const capped = cappedSpans(markerHits.filter((hit) => hit.classId === classId));
    if (capped.length > 0) hits[classId] = capped;
  });
  const addClass = (classId: HitClass, spans: readonly TokenSpan[]): void => {
    const capped = cappedSpans(spans);
    if (capped.length > 0) hits[classId] = capped;
  };
  addClass("acronym", acronymTokens);
  addClass("passive", passiveSpans);
  addClass("toneAvoid", toneAvoidHits);
  addClass("hedgeSignal", hedgeHits);
  addClass("connectiveOpening", openingHits);
  return hits;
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
  const markerScan = scanMarkers(tokens);
  const markers = markerScan.counts;
  const passive = summarisePassive(tokens);
  const acronymTokens = acronymSpans(text, tokens);
  const acronymCount = acronymTokens.length;
  const parentheticalCount = countParentheticals(text, masks);
  const subordinationCount = countSubordination(tokens);
  const paragraphCounts = paragraphWordCounts(text, tokens);
  const toneAvoidHits = detectToneAvoidHits(tokens, options.toneAvoid ?? []);
  const connectiveCount = CONNECTIVE_CLASS_IDS.reduce((total, id) => total + markers[id], 0);
  const paragraphWords = paragraphCounts.reduce((total, count) => total + count, 0);
  const paragraphCount = paragraphCounts.length;
  const presentSentences = new Set<number>();
  tokens.forEach((token) => {
    if (token.sentenceIndex >= 0) presentSentences.add(token.sentenceIndex);
  });
  const questionSentences = countQuestionSentences(text, sentences, masks, presentSentences);
  const hedgeHits = markerScan.hits.filter(isHedgeSignalHit);
  const hedgeSignalSpans = uniqueSortedSpans(hedgeHits);
  const hedgeSentenceIds = sentenceIds(hedgeHits);
  const conditionalHits = markerScan.hits.filter((hit) => hit.classId === "conditionals");
  const conditionalSentenceIds = sentenceIds(conditionalHits);
  const limitationHits = markerScan.hits.filter((hit) => hit.classId === "limitationMarkers");
  const qualifiedSentenceIds = new Set<number>(hedgeSentenceIds);
  conditionalSentenceIds.forEach((id) => qualifiedSentenceIds.add(id));
  sentenceIds(limitationHits).forEach((id) => qualifiedSentenceIds.add(id));
  const openingHits = markerScan.hits.filter(
    (hit) => CONNECTIVE_CLASS_SET.has(hit.classId) && hit.sentenceInitial,
  );
  const openingSentenceIds = sentenceIds(openingHits);
  const hits = buildHits(
    markerScan.hits,
    acronymTokens,
    passive.spans,
    toneAvoidHits,
    hedgeHits,
    openingHits,
  );
  return {
    wordCount,
    sentenceCount: sentenceSummary.count,
    sentenceWordMedian: sentenceSummary.medianWords,
    sentenceWordP90: sentenceSummary.p90Words,
    sentenceLengths: sentenceSummary.lengthOrder,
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
    passiveSentences: passive.candidateSentenceCount,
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
    conditionalSentences: conditionalSentenceIds.size,
    hedgeSignalCount: hedgeSignalSpans.length,
    hedgeSentences: hedgeSentenceIds.size,
    qualifiedSentences: qualifiedSentenceIds.size,
    questionSentences,
    connectiveOpeningSentences: openingSentenceIds.size,
    toneAvoidCount: toneAvoidHits.length,
    toneAvoidRate: per100(toneAvoidHits.length, wordCount),
    toneAvoidHits,
    hits,
  };
}
