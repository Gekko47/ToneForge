/**
 * Public variant kit surface (Batch 18).
 *
 * Family batches append their adapter to `VARIANT_ADAPTERS` and their rule to
 * `src/analysis/deterministic/rules/variantRules.ts`. The scanner array is a
 * stable module-level identity so the tally's node-local scan cache is shared
 * between rules and the report assembly for one run.
 */
export type {
  ProfilePatch,
  VariantProfilePatch,
  VariantForm,
  VariantFamily,
  VariantGroupStatus,
  VariantOccurrence,
  VariantProfileExpectation,
  VariantRulePolicyView,
  VariantScanner,
  VariantScannerHit,
  VariantTallyContext,
  ExemptionReason,
} from "./types";
export {
  VARIANT_EXEMPTION_REASONS,
  VARIANT_FAMILIES,
  VARIANT_GROUP_STATUSES,
  VariantFamilySchema,
  VariantGroupStatusSchema,
  VariantProfileExpectationSchema,
} from "./types";
export {
  buildNodeExemptionIndex,
  configuredExceptionSet,
  findExemptionReason,
  type ExemptionQuery,
  type ExemptionRange,
  type NodeExemptionIndex,
} from "./exemptions";
export {
  collectVariantTally,
  type VariantFormCount,
  type VariantGroupTally,
  type VariantTally,
  type VariantTallyOptions,
} from "./tally";
export {
  decideGroup,
  type DecideGroupInput,
  type DecideGroupResult,
  type VariantFormCountInput,
} from "./decide";
export {
  ResolutionOptionSchema,
  VARIANT_LOW_RISK_FAMILIES,
  VariantFormSummarySchema,
  VariantGroupSummarySchema,
  summariseGroups,
  type ResolutionOption,
  type VariantFormSummary,
  type VariantGroupSummary,
} from "./groupSummary";
export { roundTripCheck, type VariantFamilyAdapter, type VariantRoundTripSample } from "./adapter";
export { VARIANT_KEY_ENTRIES, variantKey, type VariantKeyEntry } from "./variantKey";
export { UNIT_VARIANTS_ADAPTER, findUnitVariantIssues } from "./unitVariants";
export { NUMBER_DATE_ADAPTER, findNumberVariantIssues } from "./numberDateVariants";
export { TYPOGRAPHY_SCANNER } from "./typographyScanner";
export {
  TYPOGRAPHY_ADAPTER,
  findSerialCommaVariantIssues,
  findTypographyVariantIssues,
} from "./typographyVariants";
export { SERIAL_COMMA_GROUP, SERIAL_COMMA_SCANNER, scanSerialComma } from "./serialComma";
import type { VariantFamilyAdapter } from "./adapter";
import { NUMBER_DATE_ADAPTER } from "./numberDateVariants";
import { TYPOGRAPHY_ADAPTER } from "./typographyVariants";
import { UNIT_VARIANTS_ADAPTER } from "./unitVariants";
import type { VariantScanner } from "./types";

/** Registered family adapters; family batches append their own here. */
export const VARIANT_ADAPTERS: readonly VariantFamilyAdapter[] = [
  UNIT_VARIANTS_ADAPTER,
  NUMBER_DATE_ADAPTER,
  TYPOGRAPHY_ADAPTER,
];

/** Stable scanner registry identity, derived from the registered adapters. */
export const VARIANT_SCANNERS: readonly VariantScanner[] = VARIANT_ADAPTERS.map(
  (adapter) => adapter.scanner,
);
