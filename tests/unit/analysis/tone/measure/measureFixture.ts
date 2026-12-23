import {
  computeFeatures,
  type FeatureVector,
  type HitSpans,
} from "../../../../../src/analysis/tone/measure/features";
import type { MarkerCounts } from "../../../../../src/analysis/tone/measure/markers";
import {
  measuredDimensions,
  type MeasuredDimensionsInput,
} from "../../../../../src/analysis/tone/measure/measuredDimensions";
import type { MeasuredDimensionId } from "../../../../../src/analysis/tone/measure/measuredFields";
import type { ObservedDimension, ObservedValue } from "../../../../../src/analysis/tone/contracts";

type FeatureOverrides = Partial<Omit<FeatureVector, "markers" | "markerRates" | "hits">> & {
  readonly markers?: Partial<MarkerCounts>;
  readonly hits?: Partial<HitSpans>;
};

/** A deterministic 100-word, ten-sentence feature vector for threshold tests. */
export function syntheticFeatures(overrides: FeatureOverrides = {}): FeatureVector {
  const base = computeFeatures("", []);
  const { markers, hits, ...rest } = overrides;
  return {
    ...base,
    wordCount: 100,
    sentenceCount: 10,
    sentenceWordMedian: 10,
    sentenceLengths: Array.from({ length: 10 }, () => 10),
    paragraphCount: 1,
    paragraphWordCounts: [100],
    averageParagraphWords: 100,
    ...rest,
    markers: { ...base.markers, ...markers },
    hits: { ...base.hits, ...hits },
  };
}

const SAMPLE_TEXT = "The panel reviewed the report.";

export function dimensionsWith(
  overrides: FeatureOverrides = {},
  input: Partial<Omit<MeasuredDimensionsInput, "features">> = {},
): readonly ObservedDimension[] {
  return measuredDimensions({
    segmentId: input.segmentId ?? "segment-1",
    text: input.text ?? SAMPLE_TEXT,
    features: syntheticFeatures(overrides),
  });
}

export function dimensionOf(
  dimensions: readonly ObservedDimension[],
  id: MeasuredDimensionId,
): ObservedDimension {
  const found = dimensions.find((entry) => entry.dimension === id);
  if (found === undefined) throw new Error(`Missing dimension ${id}`);
  return found;
}

export function valuesOf(
  dimensions: readonly ObservedDimension[],
  id: MeasuredDimensionId,
): readonly ObservedValue[] {
  return dimensionOf(dimensions, id).values;
}

export function valueOf(
  dimensions: readonly ObservedDimension[],
  id: MeasuredDimensionId,
  field: ObservedValue["field"],
): ObservedValue["value"] | undefined {
  return valuesOf(dimensions, id).find((entry) => entry.field === field)?.value;
}
