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
import { findCapitalisationVariantIssues } from "../../../rules/variants/capitalisation";
import { findAbbreviationVariantIssues } from "../../../rules/variants/abbreviations";
import { findCitationVariantIssues } from "../../../rules/variants/citationVariants";
import { findNameVariantIssues } from "../../../rules/variants/nameForms";
import { findUsageConventionIssues } from "../../../rules/variants/usageConventions";
import { findSpellingVariantIssues } from "../../../rules/variants/spelling/findSpellingVariants";
import {
  findSerialCommaVariantIssues,
  findTypographyVariantIssues,
} from "../../../rules/variants/typographyVariants";

/** Every setting the variant families read (sparse optional sections). */
export const VARIANT_PROFILE_PATHS = [
  "variants.units.internalConsistency",
  "variants.units.systemMix",
  "variants.numbers.internalConsistency",
  "variants.punctuation.serialComma",
  "variants.capitalisation.internalConsistency",
  "variants.abbreviations.internalConsistency",
  "variants.abbreviations.firstUse",
  "variants.abbreviations.known",
  "variants.spelling.internalConsistency",
  "variants.spelling.enforceLocale",
  "variants.spelling.exceptions",
  "variants.spelling.preferred",
  "variants.citation.style",
  "variants.citation.internalConsistency",
  "variants.usage.contractions",
  "variants.usage.firstPerson",
  "variants.usage.fragmentsInLists",
  "variants.usage.passive",
  "variants.names.internalConsistency",
] as const;

export const VARIANT_RULES: readonly DeterministicRule[] = [
  {
    id: "language/variantSpelling",
    group: "language",
    scope: "text",
    category: "language.variant.spelling",
    emits: ["language.variant.spelling"],
    filterCategories: ["language.variant.spelling"],
    profilePaths: [
      "variants.spelling.internalConsistency",
      "variants.spelling.enforceLocale",
      "variants.spelling.exceptions",
      "variants.spelling.preferred",
      "language.locale",
    ],
    requiresProfile: false,
    classification: "internal_inconsistency",
    correctable: false,
    analyze: (ruleContext) =>
      findSpellingVariantIssues(ruleContext, VARIANT_SCANNERS) as unknown as DeterministicFinding[],
  },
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
  {
    id: "language/variantTypography",
    group: "language",
    scope: "text",
    category: "language.variant.typography",
    emits: ["language.variant.typography"],
    filterCategories: ["language.variant.typography"],
    profilePaths: ["typography.doubleQuotes", "typography.apostrophes", "typography.ellipsis"],
    requiresProfile: false,
    classification: "internal_inconsistency",
    correctable: false,
    analyze: (ruleContext) =>
      findTypographyVariantIssues(
        ruleContext,
        VARIANT_SCANNERS,
      ) as unknown as DeterministicFinding[],
  },
  {
    id: "language/variantSerialComma",
    group: "language",
    scope: "text",
    category: "language.variant.punctuation.serialComma",
    emits: ["language.variant.punctuation.serialComma"],
    filterCategories: ["language.variant.punctuation.serialComma"],
    profilePaths: ["variants.punctuation.serialComma"],
    requiresProfile: false,
    classification: "possible_inconsistency",
    correctable: false,
    analyze: (ruleContext) =>
      findSerialCommaVariantIssues(
        ruleContext,
        VARIANT_SCANNERS,
      ) as unknown as DeterministicFinding[],
  },
  {
    id: "language/variantCapitalisation",
    group: "language",
    scope: "text",
    category: "language.variant.capitalisation",
    emits: ["language.variant.capitalisation"],
    filterCategories: ["language.variant.capitalisation"],
    profilePaths: [
      "variants.capitalisation.internalConsistency",
      "language.capitalisation.properNouns",
      "language.capitalisation.prohibitedCapitalised",
      "language.capitalisation.headingCase",
    ],
    requiresProfile: false,
    classification: "internal_inconsistency",
    correctable: false,
    analyze: (ruleContext) =>
      findCapitalisationVariantIssues(
        ruleContext,
        VARIANT_SCANNERS,
      ) as unknown as DeterministicFinding[],
  },
  {
    id: "language/variantAbbreviations",
    group: "language",
    scope: "text",
    category: "language.variant.abbreviation",
    emits: ["language.variant.abbreviation"],
    filterCategories: ["language.variant.abbreviation"],
    profilePaths: ["variants.abbreviations.internalConsistency"],
    requiresProfile: false,
    classification: "internal_inconsistency",
    correctable: false,
    analyze: (ruleContext) =>
      findAbbreviationVariantIssues(
        ruleContext,
        VARIANT_SCANNERS,
      ) as unknown as DeterministicFinding[],
  },
  {
    id: "language/variantCitations",
    group: "language",
    scope: "text",
    category: "language.variant.citation",
    emits: ["language.variant.citation"],
    filterCategories: ["language.variant.citation"],
    profilePaths: ["variants.citation.internalConsistency", "variants.citation.style"],
    requiresProfile: false,
    classification: "internal_inconsistency",
    correctable: false,
    analyze: (ruleContext) =>
      findCitationVariantIssues(ruleContext, VARIANT_SCANNERS) as unknown as DeterministicFinding[],
  },
  {
    id: "language/usageConventions",
    group: "language",
    scope: "text",
    category: "language.variant.usage",
    emits: ["language.variant.usage"],
    filterCategories: ["language.variant.usage"],
    profilePaths: [
      "variants.usage.contractions",
      "variants.usage.firstPerson",
      "variants.usage.fragmentsInLists",
      "variants.usage.passive",
    ],
    requiresProfile: false,
    classification: "possible_inconsistency",
    correctable: false,
    analyze: (ruleContext) =>
      findUsageConventionIssues(ruleContext) as unknown as DeterministicFinding[],
  },
  {
    id: "language/variantNames",
    group: "language",
    scope: "text",
    category: "language.variant.names",
    emits: ["language.variant.names"],
    filterCategories: ["language.variant.names"],
    profilePaths: ["variants.names.internalConsistency"],
    requiresProfile: false,
    classification: "possible_inconsistency",
    correctable: false,
    analyze: (ruleContext) =>
      findNameVariantIssues(ruleContext, VARIANT_SCANNERS) as unknown as DeterministicFinding[],
  },
];
