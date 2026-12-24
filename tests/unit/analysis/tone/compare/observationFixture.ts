import type { WeightedObservation } from "../../../../../src/analysis/tone/compare/aggregate";
import { toneDimensionById } from "../../../../../src/analysis/tone/contracts/dimensions";
import type {
  ConfidenceLabel,
  SegmentObservation,
} from "../../../../../src/analysis/tone/contracts/observation";
import type { ObservedValue } from "../../../../../src/analysis/tone/contracts/observedFields";
import { fieldDimension } from "../../../../../src/analysis/tone/compare/fieldRules";
import type { SectionFunction } from "../../../../../src/analysis/structure/types";

export interface ObservationSpec {
  readonly id: string;
  readonly section: string;
  readonly values: readonly ObservedValue[];
  readonly words?: number;
  readonly fn?: SectionFunction;
  readonly confidence?: ConfidenceLabel;
}

export function observed(spec: ObservationSpec): WeightedObservation {
  const dimensions = [...new Set(spec.values.map((value) => fieldDimension(value.field)))].map(
    (dimension) => ({
      dimension,
      values: spec.values.filter((value) => fieldDimension(value.field) === dimension),
      applicable: true,
      origin: toneDimensionById(dimension).model ? ("model" as const) : ("measured" as const),
      confidence: spec.confidence ?? ("high" as const),
      evidence: [{ segmentId: spec.id, start: 0, end: 4, excerpt: "text" }],
    }),
  );
  const observation: SegmentObservation = {
    segmentId: spec.id,
    sectionId: spec.section,
    sectionFunction: spec.fn ?? "analysis",
    textHash: spec.id,
    dimensions,
  };
  return { observation, words: spec.words ?? 200 };
}

export const strength = (value: string): ObservedValue => ({
  field: "assertionStyle.strength",
  value,
});

/** `count` sections of one 200-word segment each, all with `values`. */
export function uniform(count: number, values: readonly ObservedValue[]): WeightedObservation[] {
  return Array.from({ length: count }, (_unused, index) =>
    observed({ id: `u${index}`, section: `section-${index}`, values }),
  );
}
