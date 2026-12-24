/**
 * Did the author's own wording move towards what is expected? (Batch 43)
 *
 * Local measurement only. Fact preservation is a separate check the action
 * service composes with this one; nothing here blocks an edit.
 */
import { fieldSteps } from "./compare/fieldRules";
import type { ToneIssue } from "./contracts/issue";
import type { ObservedValue } from "./contracts/observedFields";
import { computeFeatures } from "./measure/features";
import { buildMeasuredValues, MEASURED_DIMENSION_IDS } from "./measure/measuredFields";
import type { MeasuredDimensionId } from "./measure/measuredFields";
import { valueWords } from "./presentation/labels";

export type ReplacementMovement = "closer" | "about_the_same" | "further" | "not_measurable";

export interface CheckReplacementInput {
  readonly original: string;
  readonly replacement: string;
  readonly issue: Pick<ToneIssue, "dimension" | "observed" | "baseline">;
}

function measuredValues(text: string, dimension: MeasuredDimensionId): readonly ObservedValue[] {
  const features = computeFeatures(text);
  return features.sentenceCount === 0 ? [] : buildMeasuredValues(features)[dimension];
}

function isMeasured(dimension: string): dimension is MeasuredDimensionId {
  return (MEASURED_DIMENSION_IDS as readonly string[]).includes(dimension);
}

export function checkReplacement(input: CheckReplacementInput): ReplacementMovement {
  const { issue } = input;
  if (!isMeasured(issue.dimension)) return "not_measurable";
  // The issue names its values in words; the field is the one that read that way.
  const before = measuredValues(input.original, issue.dimension).find(
    (entry) => valueWords(entry.value) === issue.observed.label,
  );
  const after = measuredValues(input.replacement, issue.dimension).find(
    (entry) => entry.field === before?.field,
  );
  if (before === undefined || after === undefined || typeof before.value !== "string") {
    return "not_measurable";
  }
  const expected = issue.baseline.label.replace(/ /g, "_");
  const distance = (value: ObservedValue["value"]): number =>
    fieldSteps(before.field, value, expected);
  const moved = distance(after.value) - distance(before.value);
  if (moved < 0) return "closer";
  return moved > 0 ? "further" : "about_the_same";
}
