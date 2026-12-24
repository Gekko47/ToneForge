/**
 * Aggregate segment observations into section and document behaviour
 * (Batch 38 / W4.6). Every figure is word-weighted: enums take the mode,
 * numbers the median, and `share` is the fraction of observed words that
 * agrees with the chosen value.
 */
import type { SectionFunction } from "../../structure/types";
import { MIN_WORDS_FOR_PROFILE } from "../constants";
import type { ToneDimensionId } from "../contracts/dimensions";
import type { ConfidenceLabel, SegmentObservation } from "../contracts/observation";
import type { ObservedFieldId, ObservedValue } from "../contracts/observedFields";
import { fieldDimension, fieldSteps } from "./fieldRules";

export interface WeightedObservation {
  readonly observation: SegmentObservation;
  readonly words: number;
}

export interface FieldAggregate {
  readonly field: ObservedFieldId;
  readonly dimension: ToneDimensionId;
  readonly value: ObservedValue["value"];
  readonly words: number;
  readonly share: number;
  /** Sections in which the field was observed at all. */
  readonly sections: number;
}

export type FieldAggregates = ReadonlyMap<ObservedFieldId, FieldAggregate>;

export interface SectionAggregate {
  readonly sectionId: string;
  readonly sectionFunction: SectionFunction;
  readonly words: number;
  /** Fields with at least `MIN_WORDS_FOR_PROFILE` observed words. */
  readonly fields: FieldAggregates;
}

export interface DocumentAggregate {
  readonly words: number;
  readonly sectionCount: number;
  readonly sections: readonly SectionAggregate[];
  readonly fields: FieldAggregates;
}

interface Sample {
  readonly value: ObservedValue["value"];
  readonly words: number;
  readonly sectionId: string;
}

const CONFIDENCE_RANK: Readonly<Record<ConfidenceLabel, number>> = {
  low: 0,
  moderate: 1,
  high: 2,
};

/** A value counts when the model was at least moderately sure, or it was measured. */
export function isReliable(origin: string, confidence: ConfidenceLabel): boolean {
  return origin === "measured" || CONFIDENCE_RANK[confidence] >= CONFIDENCE_RANK.moderate;
}

function collect(entries: readonly WeightedObservation[]): Map<ObservedFieldId, Sample[]> {
  const samples = new Map<ObservedFieldId, Sample[]>();
  entries.forEach(({ observation, words }) => {
    observation.dimensions.forEach((dimension) => {
      if (!dimension.applicable || !isReliable(dimension.origin, dimension.confidence)) return;
      const seen = new Set<ObservedFieldId>();
      dimension.values.forEach((value) => {
        const { field } = value as ObservedValue;
        // A list answer (stance) is represented by its first, primary value.
        if (seen.has(field)) return;
        seen.add(field);
        const list = samples.get(field) ?? [];
        list.push({
          value: (value as ObservedValue).value,
          words,
          sectionId: observation.sectionId,
        });
        samples.set(field, list);
      });
    });
  });
  return samples;
}

function weightedMedian(samples: readonly Sample[], total: number): number {
  const sorted = [...samples].sort((left, right) => Number(left.value) - Number(right.value));
  let seen = 0;
  const middle = sorted.find((sample) => {
    seen += sample.words;
    return seen * 2 >= total;
  });
  return Number(middle?.value ?? 0);
}

function weightedMode(samples: readonly Sample[]): ObservedValue["value"] {
  const weights = new Map<ObservedValue["value"], number>();
  samples.forEach((sample) => {
    weights.set(sample.value, (weights.get(sample.value) ?? 0) + sample.words);
  });
  const ranked = [...weights].sort(
    (left, right) => right[1] - left[1] || String(left[0]).localeCompare(String(right[0])),
  );
  return ranked[0]?.[0] ?? "";
}

function aggregateField(field: ObservedFieldId, samples: readonly Sample[]): FieldAggregate {
  const words = samples.reduce((total, sample) => total + sample.words, 0);
  const numeric = samples.every((sample) => typeof sample.value === "number");
  const value = numeric ? weightedMedian(samples, words) : weightedMode(samples);
  const agreeing = samples
    .filter((sample) => fieldSteps(field, sample.value, value) === 0)
    .reduce((total, sample) => total + sample.words, 0);
  return {
    field,
    dimension: fieldDimension(field),
    value,
    words,
    share: words === 0 ? 0 : agreeing / words,
    sections: new Set(samples.map((sample) => sample.sectionId)).size,
  };
}

function aggregateFields(
  entries: readonly WeightedObservation[],
  minimumWords: number,
): FieldAggregates {
  const fields = new Map<ObservedFieldId, FieldAggregate>();
  collect(entries).forEach((samples, field) => {
    const aggregate = aggregateField(field, samples);
    if (aggregate.words >= minimumWords) fields.set(field, aggregate);
  });
  return fields;
}

export function aggregateObservations(entries: readonly WeightedObservation[]): DocumentAggregate {
  const bySection = new Map<string, WeightedObservation[]>();
  entries.forEach((entry) => {
    const list = bySection.get(entry.observation.sectionId) ?? [];
    list.push(entry);
    bySection.set(entry.observation.sectionId, list);
  });
  const sections = [...bySection].map(([sectionId, list]) => ({
    sectionId,
    sectionFunction: list[0]?.observation.sectionFunction ?? ("unknown" as SectionFunction),
    words: list.reduce((total, entry) => total + entry.words, 0),
    fields: aggregateFields(list, MIN_WORDS_FOR_PROFILE),
  }));
  return {
    words: entries.reduce((total, entry) => total + entry.words, 0),
    sectionCount: sections.length,
    sections,
    fields: aggregateFields(entries, 0),
  };
}
