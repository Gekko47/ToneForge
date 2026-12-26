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
  VariantOccurrenceSchema,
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
export {
  roundTripCheck,
  type VariantFamilyAdapter,
  type VariantRenderContext,
  type VariantRoundTripSample,
} from "./adapter";
export { VARIANT_KEY_ENTRIES, variantKey, type VariantKeyEntry } from "./variantKey";
export { UNIT_VARIANTS_ADAPTER, findUnitVariantIssues } from "./unitVariants";
export {
  ABBREVIATIONS_ADAPTER,
  ABBREVIATIONS_SCANNER,
  findAbbreviationVariantIssues,
} from "./abbreviations";
export {
  ABBREVIATION_DRIFT_PREFIX,
  ABBREVIATION_EXPANSION_PREFIX,
  ABBREVIATION_SHORT_PREFIX,
  DEFINED_FORM_ID,
} from "./abbreviationDefinitions";
export {
  CAPITALISATION_ADAPTER,
  CAPITALISATION_GROUP_CAP,
  CAPITALISATION_SCANNER,
  findCapitalisationVariantIssues,
} from "./capitalisation";
export {
  CITATION_ADAPTER,
  CITATION_EXCLUDED_REASON,
  CITATION_GROUP,
  CITATION_SCANNER,
  findCitationVariantIssues,
} from "./citationVariants";
export { classifyHeading, emitHeadingGroups, HEADING_GROUP_PREFIX } from "./capitalisationHeadings";
export { NUMBER_DATE_ADAPTER, findNumberVariantIssues } from "./numberDateVariants";
export {
  SPELLING_ADAPTER,
  SPELLING_SCANNER,
  SPELLING_SURFACES,
  findSpellingVariantIssues,
} from "./spelling/findSpellingVariants";
export { USAGE_GROUP, USAGE_SCANNER, findUsageConventionIssues } from "./usageConventions";
export { TYPOGRAPHY_SCANNER } from "./typographyScanner";
export {
  TYPOGRAPHY_ADAPTER,
  findSerialCommaVariantIssues,
  findTypographyVariantIssues,
} from "./typographyVariants";
export { SERIAL_COMMA_GROUP, SERIAL_COMMA_SCANNER, scanSerialComma } from "./serialComma";
export { VARIANT_ADAPTERS, VARIANT_SCANNERS } from "./registry";
export {
  buildResolution,
  formLabelOf,
  mergeResolutionFindings,
  type BuildResolutionOptions,
  type VariantManualEdit,
  type VariantResolution,
} from "./resolutions";
export { ruleInfoFor, type RuleInfo } from "./resolutionRules";
