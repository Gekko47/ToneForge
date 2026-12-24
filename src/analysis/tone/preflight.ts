/**
 * What a tone review would send, computed locally before consent to run
 * (Batch 36 / W4.4). No provider, network or clock is involved.
 */
import {
  TONE_MAX_ADJUDICATIONS,
  TONE_MAX_CONCURRENCY,
  TONE_MAX_SEGMENTS,
  TONE_MAX_SEGMENTS_FULL,
} from "./constants";
import type { ToneReviewScope } from "./contracts/request";
import { batchSegments, type ToneBatch } from "./segment/batcher";
import { sampleSegments, type SamplingResult } from "./segment/sampler";
import type { SegmentationResult } from "./segment/segmenter";

export const TONE_ROUNDS_FORMULA = `rounds = ceil(batches / ${TONE_MAX_CONCURRENCY})`;

export interface TonePreflightEstimate {
  readonly scope: ToneReviewScope;
  readonly sections: number;
  readonly segments: number;
  readonly characters: number;
  readonly batches: number;
  readonly estimatedRounds: number;
  readonly adjudicationCap: number;
  readonly sampled: boolean;
  readonly sectionsOmitted: number;
  readonly edgePairCoverageLimited: boolean;
}

export interface TonePreflight {
  readonly quick: TonePreflightEstimate;
  readonly full: TonePreflightEstimate;
  /** Quick only when the document is larger than the Quick cap. */
  readonly defaultScope: ToneReviewScope;
  readonly eligibleSegments: number;
  readonly skippedSegments: number;
  readonly formula: string;
}

export interface TonePlan {
  readonly sampling: SamplingResult;
  readonly batches: readonly ToneBatch[];
}

/** The segments and batches a run at `scope` would send. */
export function planToneRun(segmentation: SegmentationResult, scope: ToneReviewScope): TonePlan {
  const cap = scope === "quick" ? TONE_MAX_SEGMENTS : TONE_MAX_SEGMENTS_FULL;
  const sampling = sampleSegments(segmentation.segments, cap);
  return { sampling, batches: batchSegments(sampling.segments) };
}

function estimate(segmentation: SegmentationResult, scope: ToneReviewScope): TonePreflightEstimate {
  const { sampling, batches } = planToneRun(segmentation, scope);
  return {
    scope,
    sections: new Set(sampling.segments.map((segment) => segment.sectionId)).size,
    segments: sampling.segments.length,
    characters: batches.reduce((total, batch) => total + batch.characters, 0),
    batches: batches.length,
    estimatedRounds: Math.ceil(batches.length / TONE_MAX_CONCURRENCY),
    adjudicationCap: TONE_MAX_ADJUDICATIONS,
    sampled: sampling.sampled,
    sectionsOmitted: sampling.sectionsOmitted,
    edgePairCoverageLimited: sampling.edgePairCoverageLimited,
  };
}

export function buildTonePreflight(segmentation: SegmentationResult): TonePreflight {
  return {
    quick: estimate(segmentation, "quick"),
    full: estimate(segmentation, "full"),
    defaultScope: segmentation.segments.length > TONE_MAX_SEGMENTS ? "quick" : "full",
    eligibleSegments: segmentation.segments.length,
    skippedSegments: segmentation.skippedSegments,
    formula: TONE_ROUNDS_FORMULA,
  };
}
