/**
 * Merge measured and model observations for one segment (ADR-0183).
 *
 * A measured value is never overwritten. The model fills the fields code did
 * not measure. Where both answered, agreement raises confidence to high;
 * disagreement keeps the measured value, records the model's beside it and
 * lowers the confidence. The result carries all sixteen dimensions in registry
 * order.
 */
import { TONE_MAX_EVIDENCE_SPANS } from "../constants";
import { TONE_DIMENSION_IDS, type ToneDimensionId } from "../contracts/dimensions";
import type { ConfidenceLabel, ObservedDimension } from "../contracts/observation";
import type { ModelDimension } from "./responseSchema";

const ONE_LOWER: Readonly<Record<ConfidenceLabel, ConfidenceLabel>> = {
  high: "moderate",
  moderate: "low",
  low: "low",
};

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
  if (measured?.applicable !== true) {
    return {
      dimension,
      values: model.values,
      applicable: true,
      origin: "model",
      confidence: model.confidence,
      evidence: model.evidence.slice(0, TONE_MAX_EVIDENCE_SPANS),
    };
  }
  const measuredFields = new Map(measured.values.map((entry) => [entry.field, entry.value]));
  const added = model.values.filter((entry) => !measuredFields.has(entry.field));
  const shared = model.values.filter((entry) => measuredFields.has(entry.field));
  const disputed = shared.filter((entry) => measuredFields.get(entry.field) !== entry.value);
  return {
    dimension,
    values: [...measured.values, ...added],
    applicable: true,
    origin: "hybrid",
    confidence:
      disputed.length > 0
        ? ONE_LOWER[measured.confidence]
        : shared.length > 0
          ? "high"
          : model.confidence,
    evidence: [...model.evidence, ...measured.evidence].slice(0, TONE_MAX_EVIDENCE_SPANS),
    ...(disputed.length > 0 ? { disputed } : {}),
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
