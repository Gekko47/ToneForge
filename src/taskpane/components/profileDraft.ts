/**
 * Pure ProfileEditor draft helpers (Batch 19 refactor).
 *
 * Moved out of the oversized `ProfileEditor.tsx` so the variant-edit wiring
 * stays a small mount and the dirty gate is testable without Office or React.
 */
import {
  StyleProfileSchema,
  type HouseStyle,
  type StyleProfile,
  type TypographyRules,
} from "../../core/domain/StyleProfile";
import {
  withStyleProfileVariants,
  type StyleProfileVariants,
} from "../../core/domain/StyleProfileVariants";
import { diffProfiles } from "../../style/versioning";

/** The deterministic style fields the profile editor owns. */
export interface ProfileFormValues {
  name: string;
  emDash: TypographyRules["emDash"];
  enDashSpacing: TypographyRules["enDashSpacing"];
  doubleQuotes: TypographyRules["doubleQuotes"];
  singleQuotes: TypographyRules["singleQuotes"];
  apostrophes: TypographyRules["apostrophes"];
  decimalSeparator: TypographyRules["decimalSeparator"];
  thousandsSeparator: TypographyRules["thousandsSeparator"];
  ellipsis: TypographyRules["ellipsis"];
  titleCaseWords: string;
  spellingVariant: HouseStyle["spellingVariant"];
}

export interface ProfileValidation {
  candidate: StyleProfile;
  profile: StyleProfile | null;
  errors: Record<string, string>;
}

export function profileToValues(profile: StyleProfile): ProfileFormValues {
  return {
    name: profile.name,
    emDash: profile.typography.emDash,
    enDashSpacing: profile.typography.enDashSpacing,
    doubleQuotes: profile.typography.doubleQuotes,
    singleQuotes: profile.typography.singleQuotes,
    apostrophes: profile.typography.apostrophes,
    decimalSeparator: profile.typography.decimalSeparator,
    thousandsSeparator: profile.typography.thousandsSeparator,
    ellipsis: profile.typography.ellipsis,
    titleCaseWords: profile.houseStyle.capitalization.titleCaseWords.join("\n"),
    spellingVariant: profile.houseStyle.spellingVariant,
  };
}

/**
 * Build the edited profile from the form values.
 *
 * The typography block is rebuilt from `baseProfile.typography` rather than
 * enumerated field by field, so a setting this form does not yet expose keeps
 * whatever the profile already had instead of being reset to the schema default
 * by an unrelated edit. The spread also preserves the sparse `variants` root.
 */
export function buildCandidate(values: ProfileFormValues, baseProfile: StyleProfile): StyleProfile {
  return {
    ...baseProfile,
    name: values.name,
    typography: {
      ...baseProfile.typography,
      emDash: values.emDash,
      enDashSpacing: values.enDashSpacing,
      doubleQuotes: values.doubleQuotes,
      singleQuotes: values.singleQuotes,
      apostrophes: values.apostrophes,
      decimalSeparator: values.decimalSeparator,
      thousandsSeparator: values.thousandsSeparator,
      ellipsis: values.ellipsis,
    },
    houseStyle: {
      ...baseProfile.houseStyle,
      capitalization: {
        ...baseProfile.houseStyle.capitalization,
        titleCaseWords: values.titleCaseWords
          .split(/\r?\n/u)
          .map((line) => line.trim())
          .filter((line) => line.length > 0),
      },
      spellingVariant: values.spellingVariant,
    },
  };
}

function fieldFromPath(path: readonly (string | number)[]): string {
  const [section, field, nestedField] = path;
  if (section === "houseStyle" && field === "capitalization" && nestedField !== undefined) {
    return `capitalization.${String(nestedField)}`;
  }
  return path.map(String).join(".");
}

export function validateValues(
  values: ProfileFormValues,
  baseProfile: StyleProfile,
): ProfileValidation {
  const candidate = buildCandidate(values, baseProfile);
  const errors: Record<string, string> = {};

  const result = StyleProfileSchema.safeParse(candidate);
  if (!result.success) {
    result.error.issues.forEach((issue) => {
      const field = fieldFromPath(issue.path);
      if (!errors[field]) {
        errors[field] = issue.message;
      }
    });
  }

  return {
    candidate,
    profile: result.success ? result.data : null,
    errors,
  };
}

export function sameEditableSnapshot(left: StyleProfile, right: StyleProfile): boolean {
  return diffProfiles(left, right).changedCount === 0;
}

export interface VariantDraftState {
  values: ProfileFormValues;
  baseProfile: StyleProfile;
  draftBaseProfile: StyleProfile;
  savedProfile: StyleProfile | null;
}

export interface VariantDraftEdit {
  baseProfile: StyleProfile;
  values: ProfileFormValues;
  dirty: boolean;
  savedAt: null;
  error: null;
  fieldErrors: Record<string, string>;
}

/** Apply one StyleVariantSettings edit to the ProfileEditor draft state. */
export function applyVariantDraftEdit(
  prev: VariantDraftState,
  nextVariants: StyleProfileVariants | undefined,
): VariantDraftEdit {
  const merged = withStyleProfileVariants(
    buildCandidate(prev.values, prev.baseProfile),
    nextVariants,
  );
  const values = profileToValues(merged);
  const validation = validateValues(values, merged);
  const nextDraft = validation.profile ?? validation.candidate;
  return {
    baseProfile: merged,
    values,
    dirty: !sameEditableSnapshot(nextDraft, prev.savedProfile ?? prev.draftBaseProfile),
    savedAt: null,
    error: null,
    fieldErrors: validation.errors,
  };
}
