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
import type { ToneCoverage, ToneReportLimits, ToneReportSummary } from "../contracts/report";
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
}

export function buildCoverage(input: CoverageInput): ToneCoverage {
  const { segmentation, sampling, profile, adjudication } = input;
  const limitations: string[] = [];
  const note = (when: boolean, message: string): void => {
    if (when) limitations.push(message);
  };
  note(input.cancelled, "The review was cancelled before it finished.");
  note(sampling.sampled, "Only a sample of the document was reviewed.");
  note(segmentation.skippedSegments > 0, "Some passages were too short to assess.");
  note(profile.segmentsFailed > 0, "Some passages could not be sent to the provider.");
  note(profile.segmentsUnparseable > 0, "Some answers could not be read.");
  note(profile.invalidExcerpts > 0, "Some quotes did not match the document and were dropped.");
  note(profile.truncatedBatches > 0, "Some answers were cut short and asked again.");
  note(input.candidatesCapped > 0, "Some smaller differences were not listed.");
  note(adjudication.capped + adjudication.skipped > 0, "Some differences were not checked again.");
  const complete =
    !input.cancelled &&
    !sampling.sampled &&
    profile.segmentsFailed === 0 &&
    profile.segmentsUnparseable === 0 &&
    input.candidatesCapped === 0 &&
    adjudication.capped === 0 &&
    adjudication.skipped === 0;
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
