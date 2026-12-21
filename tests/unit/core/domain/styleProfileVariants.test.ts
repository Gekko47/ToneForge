import { describe, expect, it } from "vitest";
import {
  pruneStyleProfileVariants,
  readVariantValue,
  resolveVariants,
  StyleProfileVariantsSchema,
  withStyleProfileVariants,
  writeVariantValue,
  type StyleProfileVariants,
} from "../../../../src/core/domain/StyleProfileVariants";
import {
  createEmptyProfile,
  deterministicProfileOf,
  StyleProfileSchema,
  type StyleProfile,
} from "../../../../src/core/domain/StyleProfile";
import { createGovernanceProfile } from "../../../../src/core/domain/GovernanceProfile";
import { resolveResolvedPolicy } from "../../../../src/core/domain/ResolvedPolicy";

function castVariants(value: unknown): StyleProfileVariants {
  return value as StyleProfileVariants;
}

describe("StyleProfileVariants sparse root", () => {
  it("accepts an empty root and rejects unimplemented family sections", () => {
    expect(StyleProfileVariantsSchema.parse({})).toEqual({});
    expect(StyleProfileVariantsSchema.safeParse({ spelling: {} }).success).toBe(false);
    expect(StyleProfileVariantsSchema.safeParse({ units: {} }).success).toBe(false);
    expect(StyleProfileVariantsSchema.safeParse({ unknown: true }).success).toBe(false);
  });

  it("leaves an absent variants key absent through schema parse and JSON round-trip", () => {
    const profile = createEmptyProfile("Sparse root");
    expect(Object.prototype.hasOwnProperty.call(profile, "variants")).toBe(false);
    expect(JSON.stringify(profile)).not.toContain('"variants"');

    const parsed = StyleProfileSchema.parse(profile);
    expect(Object.prototype.hasOwnProperty.call(parsed, "variants")).toBe(false);
    expect(JSON.stringify(parsed)).not.toContain('"variants"');

    const roundTripped = StyleProfileSchema.parse(JSON.parse(JSON.stringify(parsed)));
    expect(roundTripped).toEqual(parsed);
    expect(JSON.stringify(roundTripped)).toBe(JSON.stringify(parsed));
  });

  it("preserves a present sparse key through resolveResolvedPolicy and deterministicProfileOf", () => {
    const base = createEmptyProfile("Sparse preserved");
    const profile = StyleProfileSchema.parse({ ...base, variants: {} });
    expect(profile.variants).toEqual({});
    const resolved = resolveResolvedPolicy(profile, createGovernanceProfile(profile));
    expect(resolved.profile.variants).toEqual({});
    expect(deterministicProfileOf(profile).variants).toEqual({});

    const synthetic = {
      ...base,
      variants: castVariants({ demo: { enabled: true } }),
    } as StyleProfile;
    const projected = deterministicProfileOf(synthetic);
    expect(projected.variants).toEqual(castVariants({ demo: { enabled: true } }));
  });

  it("resolveVariants supplies the default view without mutating the profile", () => {
    const profile = createEmptyProfile("Resolve");
    const resolved = resolveVariants(profile);
    expect(resolved).toEqual({});
    const sparse = { ...profile, variants: castVariants({ demo: { enabled: true } }) };
    const view = resolveVariants(sparse) as unknown as Record<string, unknown>;
    expect(view).toEqual({ demo: { enabled: true } });
    view.injected = true;
    expect((sparse.variants as unknown as Record<string, unknown>).injected).toBeUndefined();
  });

  it("withStyleProfileVariants omits defaults and removes the root when cleared", () => {
    const profile = createEmptyProfile("With variants");
    expect(withStyleProfileVariants(profile, undefined)).toBe(profile);
    expect(withStyleProfileVariants(profile, {})).toBe(profile);

    const sparse = castVariants({ demo: { enabled: true, empty: {}, list: [] } });
    const added = withStyleProfileVariants(profile, sparse);
    expect(added.variants).toEqual(castVariants({ demo: { enabled: true } }));
    expect(JSON.stringify(added)).toContain('"variants"');

    const removed = withStyleProfileVariants(added, undefined);
    expect(Object.prototype.hasOwnProperty.call(removed, "variants")).toBe(false);
    expect(JSON.stringify(removed)).not.toContain('"variants"');
  });

  it("prunes empty sections, arrays and undefined values", () => {
    expect(pruneStyleProfileVariants(undefined)).toBeUndefined();
    expect(pruneStyleProfileVariants(castVariants({ demo: {} }))).toBeUndefined();
    expect(pruneStyleProfileVariants(castVariants({ demo: { list: [], flag: true } }))).toEqual(
      castVariants({ demo: { flag: true } }),
    );
  });

  it("reads defaults and writes sparse settings, deleting fields at default", () => {
    const setting = { section: "demo", field: "enabled", defaultValue: false };
    expect(readVariantValue(undefined, setting)).toBe(false);
    const enabled = writeVariantValue(undefined, setting, true);
    expect(enabled).toEqual(castVariants({ demo: { enabled: true } }));
    expect(readVariantValue(enabled, setting)).toBe(true);
    expect(writeVariantValue(enabled, setting, false)).toBeUndefined();

    const selected = { section: "demo", field: "mode", defaultValue: "unspecified" };
    const strict = writeVariantValue(enabled, selected, "strict");
    expect(strict).toEqual(castVariants({ demo: { enabled: true, mode: "strict" } }));
    expect(writeVariantValue(strict, selected, "unspecified")).toEqual(enabled);
  });
});
