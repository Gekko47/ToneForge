/**
 * Sparse optional StyleProfile variants root (Batch 19 / D18; spelling Batch 27).
 *
 * No section or field carries `.default(...)`: a default is supplied by
 * `resolveVariants`, never serialized, so a profile that uses no variant adds
 * zero bytes to every retained snapshot. Family batches add their optional
 * section to `StyleProfileVariantsSchema` and their defaults to
 * `resolveVariants`. The state version stays 16 — the root is additive and old
 * records parse without it. Sparse writers and patch application live in
 * `variantStorage.ts` and are re-exported here.
 */
import { z } from "zod";

/** The most entries any list setting holds. */
export const LIST_SETTING_MAX = 200;

/** Sparse `variants.units` section (Batch 20). Defaults live in `resolveVariants`. */
export const UnitsVariantsSchema = z
  .object({
    internalConsistency: z.boolean().optional(),
    systemMix: z.boolean().optional(),
  })
  .strict();
export type UnitsVariants = z.infer<typeof UnitsVariantsSchema>;

/** Sparse `variants.numbers` section (Batch 21). Defaults live in `resolveVariants`. */
export const NumbersVariantsSchema = z
  .object({
    internalConsistency: z.boolean().optional(),
  })
  .strict();
export type NumbersVariants = z.infer<typeof NumbersVariantsSchema>;

/** Sparse `variants.capitalisation` section (Batch 24). Defaults live in `resolveVariants`. */
export const CapitalisationVariantsSchema = z
  .object({
    internalConsistency: z.boolean().optional(),
  })
  .strict();
export type CapitalisationVariants = z.infer<typeof CapitalisationVariantsSchema>;

/** Sparse `variants.abbreviations` section (Batch 25). Defaults live in `resolveVariants`. */
export const AbbreviationsVariantsSchema = z
  .object({
    internalConsistency: z.boolean().optional(),
    firstUse: z.boolean().optional(),
    known: z.array(z.string().trim().min(1)).max(LIST_SETTING_MAX).optional(),
  })
  .strict();
export type AbbreviationsVariants = z.infer<typeof AbbreviationsVariantsSchema>;

/** The closed spelling preference family set (Batch 27, D18). */
export const SPELLING_PREFERENCE_FAMILIES = [
  "our",
  "re",
  "ise",
  "yse",
  "ll",
  "ogue",
  "ence",
  "aeoe",
  "compound",
] as const;
export type SpellingFamily = (typeof SPELLING_PREFERENCE_FAMILIES)[number];
export const SpellingFamilySchema = z.enum(SPELLING_PREFERENCE_FAMILIES);
export const SpellingPreferenceSchema = z.enum(["a", "b"]);
export type SpellingPreference = z.infer<typeof SpellingPreferenceSchema>;
export const SPELLING_EXCEPTIONS_MAX = LIST_SETTING_MAX;
export const SPELLING_PREFERRED_MAX_KEYS = 9;

/** Sparse `variants.spelling` section (Batch 27). Defaults live in `resolveVariants`. */
export const SpellingVariantsSchema = z
  .object({
    internalConsistency: z.boolean().optional(),
    enforceLocale: z.boolean().optional(),
    exceptions: z.array(z.string().trim().min(1)).max(SPELLING_EXCEPTIONS_MAX).optional(),
    preferred: z
      .partialRecord(SpellingFamilySchema, SpellingPreferenceSchema)
      .refine((value) => Object.keys(value).length <= SPELLING_PREFERRED_MAX_KEYS, {
        message: `At most ${SPELLING_PREFERRED_MAX_KEYS} spelling preference families`,
      })
      .optional(),
  })
  .strict();
export type SpellingVariants = z.infer<typeof SpellingVariantsSchema>;

/** The closed serial-comma preference (D11); absence means `unspecified`. */
export const SERIAL_COMMA_PREFERENCES = ["unspecified", "serial", "nonSerial"] as const;
export type SerialCommaPreference = (typeof SERIAL_COMMA_PREFERENCES)[number];
export const SerialCommaPreferenceSchema = z.enum(SERIAL_COMMA_PREFERENCES);

/** Sparse `variants.punctuation` section (Batch 22). Defaults live in `resolveVariants`. */
export const PunctuationVariantsSchema = z
  .object({
    serialComma: SerialCommaPreferenceSchema.optional(),
  })
  .strict();
export type PunctuationVariants = z.infer<typeof PunctuationVariantsSchema>;

/** The closed citation style preference (Batch 29); absence means `none`. */
export const CITATION_STYLES = ["none", "author-date", "numeric", "footnote"] as const;
export type CitationStyle = (typeof CITATION_STYLES)[number];
export const CitationStyleSchema = z.enum(CITATION_STYLES);

/** Sparse `variants.citation` section (Batch 29). Defaults live in `resolveVariants`. */
export const CitationVariantsSchema = z
  .object({
    style: CitationStyleSchema.optional(),
    internalConsistency: z.boolean().optional(),
  })
  .strict();
export type CitationVariants = z.infer<typeof CitationVariantsSchema>;

/** Closed configured usage toggles (Batch 30, R:B2.11); absence means `unspecified`. */
export const USAGE_TOGGLE_VALUES = ["unspecified", "allow", "avoid"] as const;
export type UsageToggle = (typeof USAGE_TOGGLE_VALUES)[number];
export const UsageToggleSchema = z.enum(USAGE_TOGGLE_VALUES);

/** Passive voice keeps the narrower closed pair (R:B2.11). */
export const PASSIVE_USAGE_VALUES = ["unspecified", "avoid"] as const;
export type PassiveUsage = (typeof PASSIVE_USAGE_VALUES)[number];
export const PassiveUsageSchema = z.enum(PASSIVE_USAGE_VALUES);

/** Sparse `variants.usage` section (Batch 30). Defaults live in `resolveVariants`. */
export const UsageVariantsSchema = z
  .object({
    contractions: UsageToggleSchema.optional(),
    firstPerson: UsageToggleSchema.optional(),
    fragmentsInLists: UsageToggleSchema.optional(),
    passive: PassiveUsageSchema.optional(),
  })
  .strict();
export type UsageVariants = z.infer<typeof UsageVariantsSchema>;

/** Sparse `variants.names` section. Defaults live in `resolveVariants`. */
export const NamesVariantsSchema = z
  .object({ internalConsistency: z.boolean().optional() })
  .strict();

/** The sparse persisted root. Family sections are added by later batches. */
export const StyleProfileVariantsSchema = z
  .object({
    units: UnitsVariantsSchema.optional(),
    numbers: NumbersVariantsSchema.optional(),
    punctuation: PunctuationVariantsSchema.optional(),
    capitalisation: CapitalisationVariantsSchema.optional(),
    abbreviations: AbbreviationsVariantsSchema.optional(),
    spelling: SpellingVariantsSchema.optional(),
    citation: CitationVariantsSchema.optional(),
    usage: UsageVariantsSchema.optional(),
    names: NamesVariantsSchema.optional(),
  })
  .strict();
export type StyleProfileVariants = z.infer<typeof StyleProfileVariantsSchema>;

/** The resolved/default units settings rules and the editor read. */
export interface ResolvedUnitsVariants {
  readonly internalConsistency: boolean;
  readonly systemMix: boolean;
}

/** The resolved/default numbers settings rules and the editor read. */
export interface ResolvedNumbersVariants {
  readonly internalConsistency: boolean;
}

/** The resolved/default punctuation settings rules and the editor read. */
export interface ResolvedPunctuationVariants {
  readonly serialComma: SerialCommaPreference;
}

/** The resolved/default capitalisation settings rules and the editor read. */
export interface ResolvedCapitalisationVariants {
  readonly internalConsistency: boolean;
}

/** The resolved/default abbreviation settings rules and the editor read. */
export interface ResolvedAbbreviationsVariants {
  readonly internalConsistency: boolean;
  /** Whether each abbreviation must be spelled out where it is first used. */
  readonly firstUse: boolean;
  /** Abbreviations the author's readers know. */
  readonly known: readonly string[];
}

/** The resolved/default spelling settings rules and the editor read. */
export interface ResolvedSpellingVariants {
  readonly internalConsistency: boolean;
  readonly enforceLocale: boolean;
  readonly exceptions: readonly string[];
  readonly preferred: Readonly<Partial<Record<SpellingFamily, SpellingPreference>>>;
}

/** The resolved/default citation settings rules and the editor read. */
export interface ResolvedCitationVariants {
  readonly style: CitationStyle;
  readonly internalConsistency: boolean;
}

/** The resolved/default configured usage settings rules and the editor read. */
export interface ResolvedUsageVariants {
  readonly contractions: UsageToggle;
  readonly firstPerson: UsageToggle;
  readonly fragmentsInLists: UsageToggle;
  readonly passive: PassiveUsage;
}

/** The resolved/default view rules and the editor read. */
export interface ResolvedStyleVariants {
  readonly units: ResolvedUnitsVariants;
  readonly numbers: ResolvedNumbersVariants;
  readonly punctuation: ResolvedPunctuationVariants;
  readonly capitalisation: ResolvedCapitalisationVariants;
  readonly abbreviations: ResolvedAbbreviationsVariants;
  readonly spelling: ResolvedSpellingVariants;
  readonly citation: ResolvedCitationVariants;
  readonly usage: ResolvedUsageVariants;
  readonly names: { readonly internalConsistency: boolean };
}

export interface VariantsSource {
  readonly variants?: StyleProfileVariants | undefined;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringList(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];
}

function usageToggle(value: unknown): UsageToggle {
  return value === "allow" || value === "avoid" ? value : "unspecified";
}

function usagePassive(value: unknown): PassiveUsage {
  return value === "avoid" ? "avoid" : "unspecified";
}

/** The default view for rules, `profilePaths` resolution and the editor. */
export function resolveVariants(profile: VariantsSource): ResolvedStyleVariants {
  const root: Record<string, unknown> = isPlainRecord(profile.variants)
    ? { ...profile.variants }
    : {};
  const units = isPlainRecord(root.units) ? root.units : undefined;
  const numbers = isPlainRecord(root.numbers) ? root.numbers : undefined;
  const punctuation = isPlainRecord(root.punctuation) ? root.punctuation : undefined;
  const capitalisation = isPlainRecord(root.capitalisation) ? root.capitalisation : undefined;
  const abbreviations = isPlainRecord(root.abbreviations) ? root.abbreviations : undefined;
  const spelling = isPlainRecord(root.spelling) ? root.spelling : undefined;
  const citation = isPlainRecord(root.citation) ? root.citation : undefined;
  const usage = isPlainRecord(root.usage) ? root.usage : undefined;
  const names = isPlainRecord(root.names) ? root.names : undefined;
  const citationStyle = citation?.style;
  const serialComma = punctuation?.serialComma;
  const spellingPreferred: Partial<Record<SpellingFamily, SpellingPreference>> = {};
  if (isPlainRecord(spelling?.preferred)) {
    Object.entries(spelling.preferred).forEach(([key, value]) => {
      if (
        (SPELLING_PREFERENCE_FAMILIES as readonly string[]).includes(key) &&
        (value === "a" || value === "b")
      ) {
        spellingPreferred[key as SpellingFamily] = value;
      }
    });
  }
  const spellingExceptions = stringList(spelling?.exceptions);
  return {
    ...root,
    units: {
      internalConsistency:
        typeof units?.internalConsistency === "boolean" ? units.internalConsistency : true,
      systemMix: typeof units?.systemMix === "boolean" ? units.systemMix : false,
    },
    numbers: {
      internalConsistency:
        typeof numbers?.internalConsistency === "boolean" ? numbers.internalConsistency : true,
    },
    punctuation: {
      serialComma:
        serialComma === "serial" || serialComma === "nonSerial" ? serialComma : "unspecified",
    },
    capitalisation: {
      internalConsistency:
        typeof capitalisation?.internalConsistency === "boolean"
          ? capitalisation.internalConsistency
          : true,
    },
    abbreviations: {
      internalConsistency:
        typeof abbreviations?.internalConsistency === "boolean"
          ? abbreviations.internalConsistency
          : true,
      firstUse: typeof abbreviations?.firstUse === "boolean" ? abbreviations.firstUse : true,
      known: stringList(abbreviations?.known),
    },
    spelling: {
      internalConsistency:
        typeof spelling?.internalConsistency === "boolean" ? spelling.internalConsistency : true,
      enforceLocale: typeof spelling?.enforceLocale === "boolean" ? spelling.enforceLocale : false,
      exceptions: spellingExceptions,
      preferred: spellingPreferred,
    },
    citation: {
      style:
        citationStyle === "author-date" ||
        citationStyle === "numeric" ||
        citationStyle === "footnote"
          ? citationStyle
          : "none",
      internalConsistency:
        typeof citation?.internalConsistency === "boolean" ? citation.internalConsistency : true,
    },
    usage: {
      contractions: usageToggle(usage?.contractions),
      firstPerson: usageToggle(usage?.firstPerson),
      fragmentsInLists: usageToggle(usage?.fragmentsInLists),
      passive: usagePassive(usage?.passive),
    },
    names: {
      internalConsistency:
        typeof names?.internalConsistency === "boolean" ? names.internalConsistency : true,
    },
  } as unknown as ResolvedStyleVariants;
}

export {
  applyProfilePatch,
  pruneStyleProfileVariants,
  readVariantPreferenceMap,
  readVariantStringList,
  readVariantValue,
  withStyleProfileVariants,
  writeVariantPreference,
  writeVariantStringList,
  writeVariantValue,
  type SparseProfilePatch,
  type VariantSettingShape,
  type VariantSettingValue,
} from "./variantStorage";
