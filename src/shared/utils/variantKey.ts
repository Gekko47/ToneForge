/**
 * Closed Style/Substance ownership map for surface-form variants (Batch 18 / D4).
 *
 * Substance compares meaning; Style owns the surface form of a word, symbol,
 * number, date, unit, quote or citation. A pair of extracted texts that differs
 * only by a form listed here is owned by Style and must not become a Substance
 * candidate. The map is deliberately closed: a lookup misses unless the whole
 * trimmed surface is a known entry, and casing folds only so that a capitalised
 * or upper-case spelling of a known form maps to the same proven key. There is
 * no stemming, no arbitrary lowercasing and no number normalisation.
 *
 * Pure and dependency-free: it imports nothing, so both `rules/variants` and
 * `analysis/consistency` can use it inside their existing ESLint boundaries.
 */

/** The closed variant families the Style engine can own. */
export const VARIANT_FAMILIES = [
  "spelling",
  "capitalisation",
  "abbreviations",
  "typography",
  "numbers",
  "units",
  "citation",
  "usage",
  "names",
] as const;

export type VariantFamily = (typeof VARIANT_FAMILIES)[number];

/** One proven equivalent set of surfaces and the Style family that owns it. */
export interface VariantKeyEntry {
  /** Unique canonical key, prefixed by the owning family. */
  readonly key: string;
  /** The Style family responsible for the difference. */
  readonly family: VariantFamily;
  /** Closed, verified surface forms that all denote the same key. */
  readonly surfaces: readonly string[];
}

function entry(
  family: VariantFamily,
  canonical: string,
  surfaces: readonly string[],
): VariantKeyEntry {
  return Object.freeze({
    key: `${family}:${canonical}`,
    family,
    surfaces: Object.freeze([...surfaces]),
  });
}

/**
 * The closed map. Every surface belongs to exactly one entry; a duplicate is a
 * module-load error rather than a last-one-wins accident.
 */
export const VARIANT_KEY_ENTRIES: readonly VariantKeyEntry[] = Object.freeze([
  // S1 spelling and hyphenation/compound pairs (D2 approved; excluded pairs such
  // as program/disk/dialog/analog, licence/license, tyre/tire, kerb/curb,
  // draught/draft and cheque/check are intentionally absent).
  entry("spelling", "organization", ["organization", "organisation"]),
  entry("spelling", "organize", ["organize", "organise"]),
  entry("spelling", "organized", ["organized", "organised"]),
  entry("spelling", "organizing", ["organizing", "organising"]),
  entry("spelling", "analyze", ["analyze", "analyse"]),
  entry("spelling", "analyzed", ["analyzed", "analysed"]),
  entry("spelling", "analyzing", ["analyzing", "analysing"]),
  entry("spelling", "color", ["color", "colour"]),
  entry("spelling", "colors", ["colors", "colours"]),
  entry("spelling", "colored", ["colored", "coloured"]),
  entry("spelling", "center", ["center", "centre"]),
  entry("spelling", "centers", ["centers", "centres"]),
  entry("spelling", "favorite", ["favorite", "favourite"]),
  entry("spelling", "favor", ["favor", "favour"]),
  entry("spelling", "behavior", ["behavior", "behaviour"]),
  entry("spelling", "catalog", ["catalog", "catalogue"]),
  entry("spelling", "defense", ["defense", "defence"]),
  entry("spelling", "email", ["email", "e-mail"]),
  entry("spelling", "online", ["online", "on-line"]),
  entry("spelling", "website", ["website", "web site"]),
  entry("spelling", "database", ["database", "data base"]),
  entry("spelling", "cooperate", ["cooperate", "co-operate"]),
  entry("spelling", "coordinate", ["coordinate", "co-ordinate"]),
  entry("spelling", "policymaker", ["policymaker", "policy maker"]),

  // S2 closed terms whose difference is only capitalisation.
  entry("capitalisation", "internet", ["internet"]),
  entry("capitalisation", "intranet", ["intranet"]),
  entry("capitalisation", "web", ["web"]),

  // S3 abbreviation and expansion forms.
  entry("abbreviations", "for-example", ["e.g.", "eg"]),
  entry("abbreviations", "that-is", ["i.e.", "ie"]),
  entry("abbreviations", "etcetera", ["etc.", "etc"]),
  entry("abbreviations", "approximately", ["approximately", "approx."]),

  // S4 typography: ellipsis and dash encodings.
  entry("typography", "ellipsis", ["...", "\u2026"]),
  entry("typography", "dash", ["--", "\u2014"]),

  // S5 number presentation forms.
  entry("numbers", "percent", ["percent", "per cent", "%"]),

  // S6 unit symbol and spelled-out forms (including the standard US/UK pair).
  entry("units", "kilometre", ["km", "kilometre", "kilometer", "kilometres", "kilometers"]),
  entry("units", "metre", ["m", "metre", "meter", "metres", "meters"]),
  entry("units", "centimetre", ["cm", "centimetre", "centimeter", "centimetres", "centimeters"]),
  entry("units", "millimetre", ["mm", "millimetre", "millimeter", "millimetres", "millimeters"]),
  entry("units", "kilogram", ["kg", "kilogram", "kilograms"]),
  entry("units", "gram", ["g", "gram", "grams"]),
  entry("units", "milligram", ["mg", "milligram", "milligrams"]),
  entry("units", "litre", ["l", "litre", "liter", "litres", "liters"]),
  entry("units", "celsius", ["\u00b0C", "celsius"]),

  // S8 citation label and abbreviation forms.
  entry("citation", "et-al", ["et al.", "et al"]),
  entry("citation", "figure", ["Fig.", "Figure"]),
  entry("citation", "table", ["Tbl.", "Table"]),

  // S9 contraction and expanded forms.
  entry("usage", "do-not", ["do not", "don't"]),
  entry("usage", "does-not", ["does not", "doesn't"]),
  entry("usage", "cannot", ["cannot", "can't"]),
  entry("usage", "is-not", ["is not", "isn't"]),

  // Endings of a company's name.
  entry("names", "limited", ["limited", "ltd", "ltd."]),
]);

const ENTRY_BY_SURFACE: ReadonlyMap<string, VariantKeyEntry> = (() => {
  const bySurface = new Map<string, VariantKeyEntry>();
  const usedKeys = new Set<string>();
  VARIANT_KEY_ENTRIES.forEach((entryValue) => {
    if (usedKeys.has(entryValue.key)) {
      throw new Error(`Duplicate variant key "${entryValue.key}"`);
    }
    usedKeys.add(entryValue.key);
    entryValue.surfaces.forEach((surface) => {
      const lookup = surface.trim().toLowerCase();
      const existing = bySurface.get(lookup);
      if (existing !== undefined) {
        throw new Error(
          `Surface "${surface}" is claimed by both "${existing.key}" and "${entryValue.key}"`,
        );
      }
      bySurface.set(lookup, entryValue);
    });
  });
  return bySurface;
})();

/**
 * The canonical Style key for a closed variant surface, or `null`.
 *
 * `enabledFamilies` is the run's enabled Style families; a family that is not
 * enabled does not claim the surface, so Substance keeps its candidate.
 */
export function variantKey(text: string, enabledFamilies: readonly VariantFamily[]): string | null {
  const lookup = text.trim().toLowerCase();
  if (lookup.length === 0) return null;
  const entryValue = ENTRY_BY_SURFACE.get(lookup);
  if (entryValue === undefined) return null;
  return enabledFamilies.includes(entryValue.family) ? entryValue.key : null;
}
