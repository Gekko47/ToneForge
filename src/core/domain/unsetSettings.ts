/**
 * Settings whose stored value is only a default nobody chose (ADR-0195).
 *
 * The schema gives each of these a value, so a profile learned from a sample held
 * "no thousands separator" when the sample never showed one, and reviews enforced
 * it. A path in `StyleProfile.unset` is not checked, and shows as "Not set".
 * Choosing any value, the default included, takes the path off the list.
 */
import type { StyleProfile } from "./StyleProfile";

/** Each setting that can be unset, with the findings that would enforce it. */
const FINDINGS = {
  "typography.emDash": "typography.emDash",
  "typography.enDashSpacing": "typography.enDashSpacing",
  "typography.doubleQuotes": "typography.doubleQuotes",
  "typography.singleQuotes": "typography.singleQuotes",
  "typography.apostrophes": "typography.apostrophes",
  "typography.ellipsis": "typography.ellipsis",
  "typography.decimalSeparator": "typography.decimalSeparator",
  "typography.thousandsSeparator": "typography.thousandsSeparator",
  "language.numbers.percentageSpacing": "language.number.percentageSpacing",
  "language.dates.formats": "language.date.format",
  "language.currency.representation": "language.currency.representation",
  "language.currency.symbolSpacing": "language.currency.spacing",
  "language.units.valueSpacing": "language.unit.spacing",
  "language.units.capitalisation": "language.unit.capitalisation",
  "formatting.bodyStyle": "formatting.bodyStyle",
} as const;

export type UnsettableSetting = keyof typeof FINDINGS;

export const UNSETTABLE_SETTINGS = Object.keys(FINDINGS) as UnsettableSetting[];

export function isUnset(
  profile: { readonly unset?: readonly string[] | undefined },
  setting: UnsettableSetting,
): boolean {
  return profile.unset?.includes(setting) === true;
}

/** The profile with these settings chosen, or unset. */
export function markSettings<T extends { unset?: string[] | undefined }>(
  profile: T,
  settings: readonly string[],
  chosen: boolean,
): T {
  const kept = (profile.unset ?? []).filter((path) => !settings.includes(path));
  const unset = chosen ? kept : [...kept, ...settings].sort();
  const next = { ...profile, unset };
  if (unset.length === 0) delete (next as { unset?: string[] }).unset;
  return next;
}

/** False for a finding that would enforce a value nobody chose. */
export function enforcesAChoice(profile: StyleProfile): (finding: { category: string }) => boolean {
  const silent = new Set<string>(
    UNSETTABLE_SETTINGS.filter((setting) => isUnset(profile, setting)).map(
      (setting) => FINDINGS[setting],
    ),
  );
  return ({ category }) => !silent.has(category);
}
