import { describe, expect, it } from "vitest";
import {
  applyVariantDraftEdit,
  buildCandidate,
  profileToValues,
  sameEditableSnapshot,
} from "../../../src/taskpane/components/profileDraft";
import {
  createEmptyProfile,
  StyleProfileSchema,
  type StyleProfile,
} from "../../../src/core/domain/StyleProfile";
import {
  withStyleProfileVariants,
  type StyleProfileVariants,
} from "../../../src/core/domain/StyleProfileVariants";
import { diffProfiles, formatChangelog } from "../../../src/style/versioning";

function castVariants(value: unknown): StyleProfileVariants {
  return value as StyleProfileVariants;
}

describe("ProfileEditor variant draft wiring", () => {
  it("marks a variant-only edit dirty and keeps the sparse key in the candidate", () => {
    const profile = createEmptyProfile("Variant draft");
    const variants = castVariants({ units: { systemMix: true } });
    const edited = withStyleProfileVariants(profile, variants);

    expect(edited).not.toBe(profile);
    expect(edited.variants).toEqual(variants);
    expect(profile.variants).toBeUndefined();
    expect(sameEditableSnapshot(edited, profile)).toBe(false);
    const diff = diffProfiles(profile, edited);
    expect(diff.changedCount).toBe(1);
    expect(formatChangelog(diff)).toContain("Style variants");
  });

  it("preserves a sparse variants key through profileToValues and buildCandidate", () => {
    const profile = createEmptyProfile("Variant candidate");
    const variants = castVariants({ units: { systemMix: true } });
    const drafted = withStyleProfileVariants(profile, variants);
    const values = profileToValues(drafted);
    const candidate = buildCandidate(values, drafted);
    expect(candidate.variants).toEqual(variants);
    expect(candidate.name).toBe(drafted.name);
    expect(JSON.stringify(candidate)).toContain('"variants"');
    const parsed = StyleProfileSchema.parse(candidate) as StyleProfile;
    expect(parsed.variants).toEqual(variants);
    expect(StyleProfileSchema.parse(JSON.parse(JSON.stringify(parsed))).variants).toEqual(variants);
  });

  it("applyVariantDraftEdit reports dirty and updates the base profile", () => {
    const profile = createEmptyProfile("Variant edit");
    const variants = castVariants({ units: { systemMix: true } });
    const result = applyVariantDraftEdit(
      {
        values: profileToValues(profile),
        baseProfile: profile,
        draftBaseProfile: profile,
        savedProfile: profile,
      },
      variants,
    );
    expect(result.dirty).toBe(true);
    expect(result.baseProfile.variants).toEqual(variants);
    expect(result.savedAt).toBeNull();
    expect(result.error).toBeNull();

    const cleared = applyVariantDraftEdit(
      {
        values: result.values,
        baseProfile: result.baseProfile,
        draftBaseProfile: profile,
        savedProfile: profile,
      },
      undefined,
    );
    expect(cleared.dirty).toBe(false);
    expect(cleared.baseProfile.variants).toBeUndefined();
  });

  it("validates a default-profile candidate unchanged with no variants key", () => {
    const profile = createEmptyProfile("Variant schema");
    const candidate = buildCandidate(profileToValues(profile), profile);
    const parsed = StyleProfileSchema.parse(candidate) as StyleProfile;
    expect(Object.prototype.hasOwnProperty.call(parsed, "variants")).toBe(false);
    expect(JSON.stringify(parsed)).toBe(JSON.stringify(profile));
  });
});
