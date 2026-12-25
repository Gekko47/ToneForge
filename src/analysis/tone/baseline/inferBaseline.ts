/**
 * The document's own dominant behaviour, per field. A field is used only with
 * enough sections, enough observed words and a clear majority.
 */
import type { DocumentAggregate } from "../compare/aggregate";
import { INFER_DOMINANCE, INFER_MIN_SECTIONS, INFER_MIN_WORDS } from "../constants";
import type { ToneDimensionId } from "../contracts/dimensions";
import type { BaselineEntry } from "./types";

export interface InferredBaseline {
  readonly entries: readonly BaselineEntry[];
  /** Dimensions observed somewhere but with no usable majority. */
  readonly noDominantBaseline: readonly ToneDimensionId[];
}

export function inferBaseline(aggregate: DocumentAggregate): InferredBaseline {
  const entries: BaselineEntry[] = [];
  const observed = new Set<ToneDimensionId>();
  aggregate.fields.forEach((field) => {
    observed.add(field.dimension);
    if (
      field.sections >= INFER_MIN_SECTIONS &&
      field.words >= INFER_MIN_WORDS &&
      field.share >= INFER_DOMINANCE &&
      // Avoided terms are judged against a profile list, never against habit.
      field.field !== "lexicalPreferences.toneAvoidHits" &&
      // The score is compared through its label, or one difference shows twice.
      field.field !== "formality.score"
    ) {
      entries.push({
        dimension: field.dimension,
        field: field.field,
        value: field.value,
        origin: "inferred",
      });
    }
  });
  const covered = new Set(entries.map((entry) => entry.dimension));
  return {
    entries,
    noDominantBaseline: [...observed].filter((dimension) => !covered.has(dimension)),
  };
}
