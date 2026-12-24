import type { SectionFunction } from "../../../src/analysis/structure/types";
import type { ToneDimensionId } from "../../../src/analysis/tone/contracts/dimensions";
import type { ObservedValue } from "../../../src/analysis/tone/contracts/observedFields";

export interface DimensionFixture {
  readonly provenance: "synthetic-authored";
  readonly dimension: ToneDimensionId;
  /** How the rest of the document reads. */
  readonly usual: ObservedValue;
  /** The passage that reads differently. */
  readonly odd: ObservedValue;
  /** A section whose purpose explains the difference, where the matrix has one. */
  readonly expectedIn: SectionFunction | null;
}

export function fixture(
  dimension: ToneDimensionId,
  field: ObservedValue["field"],
  usual: ObservedValue["value"],
  odd: ObservedValue["value"],
  expectedIn: SectionFunction | null = null,
): DimensionFixture {
  return {
    provenance: "synthetic-authored",
    dimension,
    usual: { field, value: usual },
    odd: { field, value: odd },
    expectedIn,
  };
}
