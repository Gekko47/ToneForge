/**
 * Sparse variant storage helpers and profile-patch application (Batch 19 / D18;
 * spelling list and preference helpers Batch 27).
 *
 * Kept separate from `StyleProfileVariants.ts` so the schema and resolved view
 * stay readable and under the source cap; `StyleProfileVariants.ts` re-exports
 * this module's public surface.
 */
import { markSettings } from "./unsetSettings";
import type { StyleProfile } from "./StyleProfile";
import type { StyleProfileVariants } from "./StyleProfileVariants";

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

interface VariantFieldShape {
  readonly section: string;
  readonly field: string;
}

/** Read one sparse setting, falling back to its normative default. */
export function readVariantValue(
  variants: StyleProfileVariants | undefined,
  setting: VariantSettingShape,
): VariantSettingValue {
  const root = isPlainRecord(variants)
    ? (variants as unknown as Record<string, unknown>)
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

/** Read a sparse string list (for example `variants.spelling.exceptions`). */
export function readVariantStringList(
  variants: StyleProfileVariants | undefined,
  setting: VariantFieldShape,
): readonly string[] {
  const root = isPlainRecord(variants)
    ? (variants as unknown as Record<string, unknown>)
    : undefined;
  const section = root === undefined ? undefined : root[setting.section];
  const value = isPlainRecord(section) ? section[setting.field] : undefined;
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

/** Write a sparse string list; an empty list deletes the field and empty section. */
export function writeVariantStringList(
  variants: StyleProfileVariants | undefined,
  setting: VariantFieldShape,
  values: readonly string[],
): StyleProfileVariants | undefined {
  const root: Record<string, unknown> = isPlainRecord(variants) ? { ...variants } : {};
  const existing = root[setting.section];
  const section: Record<string, unknown> = isPlainRecord(existing) ? { ...existing } : {};
  const cleaned = values.map((value) => value.trim()).filter((value) => value.length > 0);
  if (cleaned.length === 0) delete section[setting.field];
  else section[setting.field] = cleaned;
  if (Object.keys(section).length === 0) delete root[setting.section];
  else root[setting.section] = section;
  return Object.keys(root).length === 0
    ? undefined
    : pruneStyleProfileVariants(root as unknown as StyleProfileVariants);
}

/** Read a sparse record of string preferences (for example `spelling.preferred`). */
export function readVariantPreferenceMap(
  variants: StyleProfileVariants | undefined,
  setting: VariantFieldShape,
): Readonly<Record<string, string>> {
  const root = isPlainRecord(variants)
    ? (variants as unknown as Record<string, unknown>)
    : undefined;
  const section = root === undefined ? undefined : root[setting.section];
  const value = isPlainRecord(section) ? section[setting.field] : undefined;
  if (!isPlainRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

/** Write one sparse preference key, deleting it and empty sections at empty value. */
export function writeVariantPreference(
  variants: StyleProfileVariants | undefined,
  setting: VariantFieldShape,
  key: string,
  value: string,
): StyleProfileVariants | undefined {
  const root: Record<string, unknown> = isPlainRecord(variants) ? { ...variants } : {};
  const existing = root[setting.section];
  const section: Record<string, unknown> = isPlainRecord(existing) ? { ...existing } : {};
  const existingField = section[setting.field];
  const preferences: Record<string, unknown> = isPlainRecord(existingField)
    ? { ...existingField }
    : {};
  if (value.length === 0) delete preferences[key];
  else preferences[key] = value;
  if (Object.keys(preferences).length === 0) delete section[setting.field];
  else section[setting.field] = preferences;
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
  /** Put the value in the list at `path`, and keep what is there. */
  readonly add?: true;
}

/** A word is written with a capital or without one, so it is on one of these lists only. */
const OPPOSITE_LIST: Readonly<Record<string, string>> = {
  properNouns: "prohibitedCapitalised",
  prohibitedCapitalised: "properNouns",
};

function addToList(section: Record<string, unknown>, path: readonly string[], value: unknown) {
  const parent = path
    .slice(0, -1)
    .reduce<unknown>((at, key) => (isPlainRecord(at) ? at[key] : undefined), section);
  const name = path[path.length - 1] ?? "";
  // A term rule is about its source. A rule back from the new name would undo the choice.
  const about = (item: unknown): unknown => (isPlainRecord(item) ? item["source"] : item);
  const lower = (item: unknown): string => (typeof item === "string" ? item.toLowerCase() : "");
  const kept = isPlainRecord(value) ? lower(value["replacement"]) : "";
  const same = (item: unknown): boolean => [lower(about(value)), kept].includes(lower(about(item)));
  const others = (key: string): unknown[] => {
    const list = isPlainRecord(parent) ? parent[key] : undefined;
    return Array.isArray(list) ? list.filter((item) => !same(item)) : [];
  };
  setNested(section, path, [...others(name), value]);
  const opposite = OPPOSITE_LIST[name];
  if (opposite !== undefined)
    setNested(section, [...path.slice(0, -1), opposite], others(opposite));
}

/** Normative defaults for sparse variant patch paths (D18). */
const VARIANT_PATCH_DEFAULTS: Readonly<Record<string, unknown>> = {
  "punctuation.serialComma": "unspecified",
  "spelling.internalConsistency": true,
  "spelling.enforceLocale": false,
  "citation.style": "none",
  "citation.internalConsistency": true,
  "usage.contractions": "unspecified",
  "usage.firstPerson": "unspecified",
  "usage.fragmentsInLists": "unspecified",
  "usage.passive": "unspecified",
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
  if (patch.add === true) addToList(section, rest, patch.value);
  else setNested(section, rest, patch.value);
  const next = { ...profile, [rootKey]: section } as unknown as StyleProfile;
  return markSettings(next, [patch.path.join(".")], true);
}
