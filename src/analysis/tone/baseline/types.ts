/** One comparable expectation and where it came from. */
import type { ToneTrait } from "../../../core/domain/SemanticStyleProfile";
import type { BaselineMode, BaselineOrigin } from "../contracts/baseline";
import type { ToneDimensionId } from "../contracts/dimensions";
import type { ObservedFieldId, ObservedValue } from "../contracts/observedFields";

export interface BaselineEntry {
  readonly dimension: ToneDimensionId;
  readonly field: ObservedFieldId;
  readonly value: ObservedValue["value"];
  readonly origin: BaselineOrigin;
  /** For `tone.stance` from a profile or preset: the traits that satisfy it. */
  readonly traits?: readonly ToneTrait[];
}

export interface BaselineSet {
  readonly mode: BaselineMode;
  readonly entries: readonly BaselineEntry[];
}

export interface ResolvedBaselines {
  readonly document: BaselineSet;
  readonly overlay?: BaselineSet;
  readonly noDominantBaseline: readonly ToneDimensionId[];
}
