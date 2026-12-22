/**
 * Sparse optional StyleProfile variants root (Batch 19 / D18).
 *
 * No section or field carries `.default(...)`: a default is supplied by
 * `resolveVariants`, never serialized, so a profile that uses no variant adds
 * zero bytes to every retained snapshot. Family batches add their optional
 * section to `StyleProfileVariantsSchema` and their defaults to
 * `resolveVariants`. The state version stays 16 — the root is additive and old
 * records parse without it.
 */
import { z } from "zod";
import type { StyleProfile } from "./StyleProfile";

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
  })
  .strict();
export type AbbreviationsVariants = z.infer<typeof AbbreviationsVariantsSchema>;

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

/** The sparse persisted root. Family sections are added by later batches. */
export const StyleProfileVariantsSchema = z
  .object({
    units: UnitsVariantsSchema.optional(),
    numbers: NumbersVariantsSchema.optional(),
    punctuation: PunctuationVariantsSchema.optional(),
    capitalisation: CapitalisationVariantsSchema.optional(),
    abbreviations: AbbreviationsVariantsSchema.optional(),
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
}

/** The resolved/default view rules and the editor read. */
export interface ResolvedStyleVariants {
  readonly units: ResolvedUnitsVariants;
  readonly numbers: ResolvedNumbersVariants;
  readonly punctuation: ResolvedPunctuationVariants;
  readonly capitalisation: ResolvedCapitalisationVariants;
  readonly abbreviations: ResolvedAbbreviationsVariants;
}

export interface VariantsSource {
  readonly variants?: StyleProfileVariants | undefined;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pruneValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.length === 0 ? undefined : [...value];
  if (isPlainRecord(value)) {
    const entries = Object.entries(value)
      .map(([key, item]) => [key, pruneValue(item)] as const)
      .filter(([, item]) => item !== undefined);
    return entries.length === 0 ? undefined : Object.fromEntries(entries);
  }
  return value;
}

/**
 * Drop undefined values and empty sections/arrays so default values never
 * serialize. Returns `undefined` when nothing non-default remains.
 */
export function pruneStyleProfileVariants(
  variants: StyleProfileVariants | undefined,
): StyleProfileVariants | undefined {
  if (variants === undefined) return undefined;
  const pruned = pruneValue(variants);
  return isPlainRecord(pruned) ? (pruned as unknown as StyleProfileVariants) : undefined;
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
  const serialComma = punctuation?.serialComma;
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
    },
  } as unknown as ResolvedStyleVariants;
}

/**
 * Set or remove the sparse root on a profile without assigning `undefined`.
 * An empty/default sparse object removes the key entirely.
 */
export function withStyleProfileVariants(
  profile: StyleProfile,
  variants: StyleProfileVariants | undefined,
): StyleProfile {
  const pruned = pruneStyleProfileVariants(variants);
  if (pruned === undefined) {
    if (profile.variants === undefined) return profile;
    const withoutVariants: StyleProfile = { ...profile };
    delete withoutVariants.variants;
    return withoutVariants;
  }
  return { ...profile, variants: pruned };
}

export interface VariantSettingShape {
  readonly section: string;
  readonly field: string;
  readonly defaultValue: string | boolean;
}

export type VariantSettingValue = string | boolean;

/** Read one sparse setting, falling back to its normative default. */
export function readVariantValue(
  variants: StyleProfileVariants | undefined,
  setting: VariantSettingShape,
): VariantSettingValue {
  const root: Record<string, unknown> | undefined = isPlainRecord(variants)
    ? { ...variants }
    : undefined;
  const section = root === undefined ? undefined : root[setting.section];
  const fieldValue = isPlainRecord(section) ? section[setting.field] : undefined;
  if (typeof fieldValue === "boolean" || typeof fieldValue === "string") return fieldValue;
  return setting.defaultValue;
}

/**
 * Write one sparse setting, deleting the field and its section when the value
 * returns to default. Returns `undefined` when the root becomes empty.
 */
export function writeVariantValue(
  variants: StyleProfileVariants | undefined,
  setting: VariantSettingShape,
  value: VariantSettingValue,
): StyleProfileVariants | undefined {
  const root: Record<string, unknown> = isPlainRecord(variants) ? { ...variants } : {};
  const existing = root[setting.section];
  const section: Record<string, unknown> = isPlainRecord(existing) ? { ...existing } : {};
  if (value === setting.defaultValue) delete section[setting.field];
  else section[setting.field] = value;
  if (Object.keys(section).length === 0) delete root[setting.section];
  else root[setting.section] = section;
  return Object.keys(root).length === 0
    ? undefined
    : pruneStyleProfileVariants(root as unknown as StyleProfileVariants);
}

/** A deterministic profile patch shape, compatible with `rules/variants` `ProfilePatch`. */
export interface SparseProfilePatch {
  readonly path: readonly string[];
  readonly value: unknown;
}

/** Normative defaults for sparse variant patch paths (D18). */
const VARIANT_PATCH_DEFAULTS: Readonly<Record<string, unknown>> = {
  "punctuation.serialComma": "unspecified",
};

function clonePlain(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(clonePlain);
  if (isPlainRecord(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clonePlain(item)]));
  }
  return value;
}

function setNested(root: Record<string, unknown>, path: readonly string[], value: unknown): void {
  const [head, ...rest] = path;
  if (head === undefined) return;
  if (rest.length === 0) {
    if (value === undefined || value === null) delete root[head];
    else root[head] = value;
    return;
  }
  const existing = root[head];
  const child: Record<string, unknown> = isPlainRecord(existing)
    ? (clonePlain(existing) as Record<string, unknown>)
    : {};
  root[head] = child;
  setNested(child, rest, value);
}

/**
 * Apply one `update_profile` patch without mutating the input profile.
 *
 * Variant paths honour D18: a value equal to the field's normative default, or
 * an explicit `null`/`undefined`, deletes the field and prunes an empty section
 * so no default is serialized. Non-variant fields are written into a cloned
 * `typography` or `language` section.
 */
export function applyProfilePatch(profile: StyleProfile, patch: SparseProfilePatch): StyleProfile {
  const [rootKey, ...rest] = patch.path;
  if (rootKey === undefined || rest.length === 0) {
    throw new Error(`Unsupported profile patch path "${patch.path.join(".")}"`);
  }
  if (rootKey === "variants") {
    const currentRoot: Record<string, unknown> = isPlainRecord(profile.variants)
      ? (clonePlain(profile.variants) as Record<string, unknown>)
      : {};
    const dotted = rest.join(".");
    const isDefault =
      patch.value === undefined ||
      patch.value === null ||
      (Object.prototype.hasOwnProperty.call(VARIANT_PATCH_DEFAULTS, dotted) &&
        patch.value === VARIANT_PATCH_DEFAULTS[dotted]);
    setNested(currentRoot, rest, isDefault ? undefined : patch.value);
    return withStyleProfileVariants(
      profile,
      pruneStyleProfileVariants(currentRoot as unknown as StyleProfileVariants),
    );
  }
  if (rootKey !== "typography" && rootKey !== "language") {
    throw new Error(`Unsupported profile patch path "${patch.path.join(".")}"`);
  }
  const existing = (profile as unknown as Record<string, unknown>)[rootKey];
  const section: Record<string, unknown> = isPlainRecord(existing)
    ? (clonePlain(existing) as Record<string, unknown>)
    : {};
  setNested(section, rest, patch.value);
  return { ...profile, [rootKey]: section } as unknown as StyleProfile;
}
