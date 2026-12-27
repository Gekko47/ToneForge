/** Assemble the coverage record, summary and constants in force. */
import {
  INFER_DOMINANCE,
  INFER_MIN_SECTIONS,
  INFER_MIN_WORDS,
  MIN_WORDS_FOR_OBSERVATION,
  SEGMENT_MAX_WORDS,
  SEGMENT_TARGET_WORDS,
  TONE_BATCH_CHAR_BUDGET,
  TONE_BATCH_MAX_SEGMENTS,
  TONE_MAX_ADJUDICATIONS,
  TONE_MAX_CANDIDATES,
  TONE_MAX_SEGMENTS,
  TONE_MAX_SEGMENTS_FULL,
} from "../constants";
import type { ToneDimensionId } from "../contracts/dimensions";
import type { ToneIssue } from "../contracts/issue";
import type {
  ToneCoverage,
  ToneLimitation,
  ToneReportLimits,
  ToneReportSummary,
} from "../contracts/report";
import type { ProfileCoverage } from "../model/profileSegments";
import type { SamplingResult } from "../segment/sampler";
import type { SegmentationResult } from "../segment/segmenter";

export interface CoverageInput {
  readonly segmentation: SegmentationResult;
  readonly sampling: SamplingResult;
  readonly profile: ProfileCoverage;
  readonly adjudication: { run: number; skipped: number; capped: number; dismissed: number };
  readonly candidatesCapped: number;
  readonly sectionsWithUnknownFunction: number;
  readonly noDominantBaseline: readonly ToneDimensionId[];
  readonly cancelled: boolean;
  /** Passages where the model disagreed with a measurement, which was kept. */
  readonly disputedPassages: number;
  /** Sentences a decision model was not asked about, or gave no answer on. */
  readonly statementsNotRead: number;
}

export function buildCoverage(input: CoverageInput): ToneCoverage {
  const { segmentation, sampling, profile, adjudication } = input;
  const limitations: ToneLimitation[] = [];
  const note = (code: ToneLimitation["code"], count: number): void => {
    if (count > 0) limitations.push({ code, count });
  };
  note("cancelled", input.cancelled ? 1 : 0);
  note("sampled", sampling.sampled ? Math.max(1, sampling.segments.length) : 0);
  note("too_short", segmentation.skippedSegments);
  note("send_failed", profile.segmentsFailed);
  note("answer_unreadable", profile.segmentsUnparseable);
  note("quote_not_found", profile.invalidExcerpts);
  note("answer_cut_short", profile.truncatedBatches);
  note("minor_not_listed", input.candidatesCapped);
  note("not_checked_again", adjudication.capped + adjudication.skipped);
  note("measurement_kept", input.disputedPassages);
  note("statements_not_read", input.statementsNotRead);
  const complete =
    !input.cancelled &&
    !sampling.sampled &&
    profile.segmentsFailed === 0 &&
    profile.segmentsUnparseable === 0 &&
    input.candidatesCapped === 0 &&
    adjudication.capped === 0 &&
    adjudication.skipped === 0 &&
    input.statementsNotRead === 0;
  return {
    complete,
    eligibleCharacters: segmentation.eligibleCharacters,
    excludedCharacters: segmentation.excludedCharacters,
    excludedByReason: { ...segmentation.excludedByReason },
    eligibleSegments: segmentation.segments.length,
    segmentsProfiled: profile.segmentsProfiled,
    segmentsCached: profile.segmentsCached,
    segmentsFailed: profile.segmentsFailed,
    segmentsUnparseable: profile.segmentsUnparseable,
    segmentsSampled: sampling.sampled ? sampling.segments.length : 0,
    adjudicationsRun: adjudication.run,
    adjudicationsSkipped: adjudication.skipped,
    adjudicationsCapped: adjudication.capped,
    adjudicationsDismissed: adjudication.dismissed,
    sectionsWithUnknownFunction: input.sectionsWithUnknownFunction,
    sectionsOmitted: sampling.sectionsOmitted,
    edgePairCoverageLimited: sampling.edgePairCoverageLimited,
    noDominantBaseline: [...input.noDominantBaseline],
    limitations,
  };
}

export function summarise(issues: readonly ToneIssue[]): ToneReportSummary {
  const summary: ToneReportSummary = {
    total: issues.length,
    byDimension: {},
    bySeverity: { high: 0, medium: 0, low: 0, informational: 0 },
    byClassification: {
      profile_departure: 0,
      internal_departure: 0,
      possible_departure: 0,
      intentional_or_expected: 0,
    },
  };
  issues.forEach((issue) => {
    summary.byDimension[issue.dimension] = (summary.byDimension[issue.dimension] ?? 0) + 1;
    summary.bySeverity[issue.severity] += 1;
    summary.byClassification[issue.classification] += 1;
  });
  return summary;
}

export const TONE_LIMITS: ToneReportLimits = Object.freeze({
  calibration: "uncalibrated",
  MIN_WORDS_FOR_OBSERVATION,
  SEGMENT_TARGET_WORDS,
  SEGMENT_MAX_WORDS,
  TONE_BATCH_CHAR_BUDGET,
  TONE_BATCH_MAX_SEGMENTS,
  TONE_MAX_SEGMENTS,
  TONE_MAX_SEGMENTS_FULL,
  TONE_MAX_CANDIDATES,
  TONE_MAX_ADJUDICATIONS,
  INFER_MIN_SECTIONS,
  INFER_MIN_WORDS,
  INFER_DOMINANCE,
});
