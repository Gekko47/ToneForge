/**
 * Rule metadata for variant resolution findings (Batch 23).
 *
 * Kept beside the resolution builder so a finding's rule id, category and
 * profile path are named in one place without circular imports through the
 * public barrel.
 */
import type { VariantFamily } from "./types";
import type { VariantGroupSummary } from "./groupSummary";

export interface RuleInfo {
  readonly ruleId: string;
  readonly category: string;
  readonly profilePath: string;
}

const FAMILY_RULES: Readonly<Record<VariantFamily, RuleInfo>> = {
  spelling: {
    ruleId: "language/variantSpelling",
    category: "language.variant.spelling",
    profilePath: "variants.spelling.internalConsistency",
  },
  capitalisation: {
    ruleId: "language/variantCapitalisation",
    category: "language.variant.capitalisation",
    profilePath: "variants.capitalisation.internalConsistency",
  },
  abbreviations: {
    ruleId: "language/variantAbbreviations",
    category: "language.variant.abbreviation",
    profilePath: "variants.abbreviations.internalConsistency",
  },
  typography: {
    ruleId: "language/variantTypography",
    category: "language.variant.typography",
    profilePath: "typography.doubleQuotes",
  },
  numbers: {
    ruleId: "language/variantNumbers",
    category: "language.variant.numbers",
    profilePath: "variants.numbers.internalConsistency",
  },
  units: {
    ruleId: "language/variantUnits",
    category: "language.variant.units",
    profilePath: "variants.units.internalConsistency",
  },
  citation: {
    ruleId: "language/variantCitations",
    category: "language.variant.citation",
    profilePath: "variants.citation.internalConsistency",
  },
  usage: {
    ruleId: "language/usageConventions",
    category: "language.variant.usage",
    profilePath: "variants.usage.contractions",
  },
  names: {
    ruleId: "language/variantNames",
    category: "language.variant.names",
    profilePath: "variants.names.internalConsistency",
  },
};

const USAGE_PROFILE_PATHS: Readonly<Record<string, string>> = {
  "usage:contractions": "variants.usage.contractions",
  "usage:first-person": "variants.usage.firstPerson",
  "usage:fragments-in-lists": "variants.usage.fragmentsInLists",
  "usage:passive": "variants.usage.passive",
};

const SERIAL_COMMA_GROUP = "typography:serial-comma";

export function ruleInfoFor(summary: Pick<VariantGroupSummary, "family" | "groupKey">): RuleInfo {
  if (summary.family === "typography" && summary.groupKey === SERIAL_COMMA_GROUP) {
    return {
      ruleId: "language/variantSerialComma",
      category: "language.variant.punctuation.serialComma",
      profilePath: "variants.punctuation.serialComma",
    };
  }
  if (summary.family === "units" && summary.groupKey === "units:system") {
    return { ...FAMILY_RULES.units, profilePath: "variants.units.systemMix" };
  }
  if (summary.family === "usage") {
    return {
      ...FAMILY_RULES.usage,
      profilePath: USAGE_PROFILE_PATHS[summary.groupKey] ?? "variants.usage.contractions",
    };
  }
  return FAMILY_RULES[summary.family];
}
