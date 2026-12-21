/**
 * Deterministic variant rule registry entries (Batch 19 / W3.2).
 *
 * Family batches append their rules here and declare their `variants.*`
 * profile paths; `ruleRegistry.ts` spreads this list into `DETERMINISTIC_RULES`
 * so the existing registry audit covers them without a second registry.
 */
import type { DeterministicRule } from "../ruleRegistry";
import type { DeterministicFinding } from "../contracts";
import { VARIANT_SCANNERS } from "../../../rules/variants";
import { findUnitVariantIssues } from "../../../rules/variants/unitVariants";
import { findNumberVariantIssues } from "../../../rules/variants/numberDateVariants";

export const VARIANT_RULES: readonly DeterministicRule[] = [
  {
    id: "language/variantUnits",
    group: "language",
    scope: "text",
    category: "language.variant.units",
    emits: ["language.variant.units"],
    filterCategories: ["language.variant.units"],
    profilePaths: ["variants.units.internalConsistency", "variants.units.systemMix"],
    requiresProfile: false,
    classification: "internal_inconsistency",
    correctable: false,
    analyze: (ruleContext) =>
      findUnitVariantIssues(ruleContext, VARIANT_SCANNERS) as unknown as DeterministicFinding[],
  },
  {
    id: "language/variantNumbers",
    group: "language",
    scope: "text",
    category: "language.variant.numbers",
    emits: ["language.variant.numbers"],
    filterCategories: ["language.variant.numbers"],
    profilePaths: ["variants.numbers.internalConsistency"],
    requiresProfile: false,
    classification: "internal_inconsistency",
    correctable: false,
    analyze: (ruleContext) =>
      findNumberVariantIssues(ruleContext, VARIANT_SCANNERS) as unknown as DeterministicFinding[],
  },
];
