/**
 * Merge measured and model observations for one segment (decisions Part B).
 *
 * A known model value wins. Agreement with the measured value raises
 * confidence to high; disagreement caps the model's own confidence at
 * moderate. The result carries all sixteen dimensions in registry order.
 */
import { TONE_MAX_EVIDENCE_SPANS } from "../constants";
import { TONE_DIMENSION_IDS, type ToneDimensionId } from "../contracts/dimensions";
import type { ConfidenceLabel, ObservedDimension } from "../contracts/observation";
import type { ObservedValue } from "../contracts/observedFields";
import type { ModelDimension } from "./responseSchema";

function hybridConfidence(
  measured: readonly ObservedValue[],
  model: ModelDimension,
): ConfidenceLabel {
  const shared = model.values.flatMap((value) => {
    const other = measured.find((entry) => entry.field === value.field);
    return other === undefined ? [] : [other.value === value.value];
  });
  if (shared.length === 0) return model.confidence;
  if (shared.every(Boolean)) return "high";
  return model.confidence === "high" ? "moderate" : model.confidence;
}

function mergeOne(
  dimension: ToneDimensionId,
  measured: ObservedDimension | undefined,
  model: ModelDimension | undefined,
): ObservedDimension {
  if (model === undefined) {
    return (
      measured ?? {
        dimension,
        values: [],
        applicable: false,
        origin: "model",
        confidence: "low",
        evidence: [],
      }
    );
  }
  const base = measured?.applicable === true ? measured : undefined;
  const answered = new Set(model.values.map((value) => value.field));
  const kept = (base?.values ?? []).filter((value) => !answered.has(value.field));
  return {
    dimension,
    values: [...kept, ...model.values],
    applicable: true,
    origin: base === undefined ? "model" : "hybrid",
    confidence: base === undefined ? model.confidence : hybridConfidence(base.values, model),
    evidence: [...model.evidence, ...(base?.evidence ?? [])].slice(0, TONE_MAX_EVIDENCE_SPANS),
  };
}

export function mergeObservations(
  measured: readonly ObservedDimension[],
  model: readonly ModelDimension[],
): ObservedDimension[] {
  return TONE_DIMENSION_IDS.map((id) =>
    mergeOne(
      id,
      measured.find((entry) => entry.dimension === id),
      model.find((entry) => entry.dimension === id),
    ),
  );
}
