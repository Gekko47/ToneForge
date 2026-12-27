/**
 * Variant report assembly (Batch 18 / R:B2.1 step 7).
 *
 * Runs the shared tally once over the examined nodes and turns its groups into
 * the typed `variantGroups` the deterministic report carries. The report never
 * creates synthetic findings for a group; aggregate form counts stay here.
 */
import type { DeterministicFinding, DeterministicRuleContext } from "./contracts";
import {
  collectVariantTally,
  summariseGroups,
  VARIANT_ADAPTERS,
  VARIANT_SCANNERS,
  type ExemptionReason,
  type VariantFamily,
  type VariantFamilyAdapter,
  type VariantGroupSummary,
  type VariantOccurrence,
  type VariantTallyContext,
} from "../../rules/variants";

export interface VariantReportCoverage {
  readonly nonExemptCount: number;
  readonly exemptCount: number;
  readonly unsupportedCount: number;
  readonly exemptionCounts: Readonly<Partial<Record<ExemptionReason, number>>>;
}

export interface VariantReport {
  readonly variantGroups: readonly VariantGroupSummary[];
  readonly variantOccurrences: readonly VariantOccurrence[];
  readonly coverage: VariantReportCoverage;
}

function configuredExceptions(
  adapters: readonly VariantFamilyAdapter[],
  policy: DeterministicRuleContext["policy"],
): Partial<Record<VariantFamily, readonly string[]>> {
  const result: Partial<Record<VariantFamily, readonly string[]>> = {};
  adapters.forEach((adapter) => {
    const values = adapter.configuredExceptions?.(policy);
    if (values !== undefined && values.length > 0) result[adapter.family] = values;
  });
  return result;
}

/** Build the typed variant groups and coverage counts for one deterministic run. */
export function buildVariantReport(
  ruleContext: VariantTallyContext & Pick<DeterministicRuleContext, "policy">,
  existingFindings: readonly DeterministicFinding[],
  adapters: readonly VariantFamilyAdapter[] = VARIANT_ADAPTERS,
): VariantReport {
  if (adapters.length === 0) {
    return {
      variantGroups: [],
      variantOccurrences: [],
      coverage: {
        nonExemptCount: 0,
        exemptCount: 0,
        unsupportedCount: 0,
        exemptionCounts: {},
      },
    };
  }
  const scanners =
    adapters === VARIANT_ADAPTERS ? VARIANT_SCANNERS : adapters.map((a) => a.scanner);
  const exceptions = configuredExceptions(adapters, ruleContext.policy);
  const tally = collectVariantTally(ruleContext, scanners, {
    ...(Object.keys(exceptions).length === 0 ? {} : { exceptions }),
  });
  return {
    variantGroups: summariseGroups(tally, adapters, ruleContext.policy, existingFindings),
    variantOccurrences: tally.occurrences,
    coverage: {
      nonExemptCount: tally.nonExemptCount,
      exemptCount: tally.exemptCount,
      unsupportedCount: tally.unsupportedCount,
      exemptionCounts: tally.exemptionCounts,
    },
  };
}
