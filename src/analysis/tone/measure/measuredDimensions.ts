/**
 * Measured tone dimensions (Batch 35 / W4.3).
 *
 * Pure, synchronous conversion of a feature vector and segment text into the
 * ten measured `ObservedDimension` entries, always in registry order. Origins
 * and confidence bands are fixed per A4/A5; evidence windows come from the
 * shared sentence scanner over the same segment text.
 */
import { scanSentences } from "../../structure/sentences";
import type {
  ConfidenceLabel,
  ModelEvidenceSpan,
  ObservationOrigin,
  ObservedDimension,
} from "../contracts/observation";
import type { ObservedValue } from "../contracts/observedFields";
import {
  HIGH_CONFIDENCE_MIN_WORDS,
  MIN_WORDS_FOR_OBSERVATION,
  MODERATE_CONFIDENCE_MIN_WORDS,
} from "../constants";
import type { VoicePerson } from "./bands";
import type { FeatureVector } from "./features";
import {
  MEASURED_DIMENSION_IDS,
  buildMeasuredValues,
  type MeasuredDimensionId,
} from "./measuredFields";
import { buildMeasuredEvidence } from "./measuredEvidence";

export interface MeasuredDimensionsInput {
  readonly segmentId: string;
  readonly text: string;
  readonly features: FeatureVector;
}

const DIMENSION_ORIGINS: Readonly<Record<MeasuredDimensionId, ObservationOrigin>> = {
  T2: "measured",
  T3: "measured",
  T5: "hybrid",
  T6: "hybrid",
  T8: "hybrid",
  T10: "hybrid",
  T11: "measured",
  T12: "hybrid",
  T13: "measured",
  T15: "measured",
};

function wordBandConfidence(wordCount: number): ConfidenceLabel {
  if (wordCount < MODERATE_CONFIDENCE_MIN_WORDS) return "low";
  if (wordCount < HIGH_CONFIDENCE_MIN_WORDS) return "moderate";
  return "high";
}

function confidenceFor(dimension: MeasuredDimensionId, features: FeatureVector): ConfidenceLabel {
  if (dimension === "T10") return "low";
  const band = wordBandConfidence(features.wordCount);
  if (
    dimension === "T5" &&
    features.markers.boosters + features.hedgeSignalCount + features.conditionalSentences < 2
  ) {
    return "low";
  }
  return band;
}

/** Convert one segment's measured features into the ten measured dimensions. */
export function measuredDimensions(input: MeasuredDimensionsInput): readonly ObservedDimension[] {
  const { segmentId, text, features } = input;
  const applicable = features.wordCount >= MIN_WORDS_FOR_OBSERVATION && features.sentenceCount > 0;
  const valuesByDimension = applicable ? buildMeasuredValues(features) : undefined;
  const sentences = applicable ? scanSentences(text) : [];
  const person = valuesByDimension?.T2.find((entry) => entry.field === "voice.person")?.value;
  return MEASURED_DIMENSION_IDS.map((dimension): ObservedDimension => {
    if (!applicable || valuesByDimension === undefined) {
      return {
        dimension,
        values: [],
        applicable: false,
        origin: DIMENSION_ORIGINS[dimension],
        confidence: "low",
        evidence: [],
      };
    }
    const values: readonly ObservedValue[] = valuesByDimension[dimension];
    const evidence: readonly ModelEvidenceSpan[] = buildMeasuredEvidence(
      segmentId,
      text,
      sentences,
      features.hits,
      dimension,
      person as VoicePerson | undefined,
    );
    return {
      dimension,
      values,
      applicable: true,
      origin: DIMENSION_ORIGINS[dimension],
      confidence: confidenceFor(dimension, features),
      evidence,
    };
  });
}
