import { describe, expect, it } from "vitest";
import {
  pruneStyleProfileVariants,
  readVariantPreferenceMap,
  readVariantStringList,
  readVariantValue,
  resolveVariants,
  StyleProfileVariantsSchema,
  withStyleProfileVariants,
  writeVariantPreference,
  writeVariantStringList,
  writeVariantValue,
  type StyleProfileVariants,
} from "../../../../src/core/domain/StyleProfileVariants";
import {
  createEmptyProfile,
  deterministicProfileOf,
  StyleProfileSchema,
} from "../../../../src/core/domain/StyleProfile";
import { createGovernanceProfile } from "../../../../src/core/domain/GovernanceProfile";
import { resolveResolvedPolicy } from "../../../../src/core/domain/ResolvedPolicy";

function castVariants(value: unknown): StyleProfileVariants {
  return value as StyleProfileVariants;
}

describe("StyleProfileVariants sparse root", () => {
  it("accepts the empty root and the implemented units, numbers, punctuation, capitalisation, abbreviation and spelling sections only", () => {
    expect(StyleProfileVariantsSchema.parse({})).toEqual({});
    expect(StyleProfileVariantsSchema.parse({ units: {} })).toEqual({ units: {} });
    expect(StyleProfileVariantsSchema.parse({ units: { systemMix: true } })).toEqual({
      units: { systemMix: true },
    });
    expect(StyleProfileVariantsSchema.parse({ numbers: {} })).toEqual({ numbers: {} });
    expect(StyleProfileVariantsSchema.parse({ numbers: { internalConsistency: false } })).toEqual({
      numbers: { internalConsistency: false },
    });
    expect(StyleProfileVariantsSchema.parse({ punctuation: {} })).toEqual({ punctuation: {} });
    expect(StyleProfileVariantsSchema.parse({ punctuation: { serialComma: "serial" } })).toEqual({
      punctuation: { serialComma: "serial" },
    });
    expect(StyleProfileVariantsSchema.parse({ punctuation: { serialComma: "nonSerial" } })).toEqual(
      { punctuation: { serialComma: "nonSerial" } },
    );
    expect(StyleProfileVariantsSchema.parse({ capitalisation: {} })).toEqual({
      capitalisation: {},
    });
    expect(
      StyleProfileVariantsSchema.parse({ capitalisation: { internalConsistency: false } }),
    ).toEqual({ capitalisation: { internalConsistency: false } });
    expect(StyleProfileVariantsSchema.parse({ abbreviations: {} })).toEqual({ abbreviations: {} });
    expect(
      StyleProfileVariantsSchema.parse({ abbreviations: { internalConsistency: false } }),
    ).toEqual({ abbreviations: { internalConsistency: false } });
    expect(StyleProfileVariantsSchema.parse({ spelling: {} })).toEqual({ spelling: {} });
    expect(StyleProfileVariantsSchema.parse({ spelling: { internalConsistency: false } })).toEqual({
      spelling: { internalConsistency: false },
    });
    expect(StyleProfileVariantsSchema.parse({ spelling: { enforceLocale: true } })).toEqual({
      spelling: { enforceLocale: true },
    });
    expect(StyleProfileVariantsSchema.parse({ spelling: { exceptions: ["Colour"] } })).toEqual({
      spelling: { exceptions: ["Colour"] },
    });
    expect(
      StyleProfileVariantsSchema.parse({
        spelling: { preferred: { our: "a", ise: "b", compound: "b" } },
      }),
    ).toEqual({ spelling: { preferred: { our: "a", ise: "b", compound: "b" } } });
    expect(
      StyleProfileVariantsSchema.parse({
        spelling: {
          preferred: {
            our: "a",
            re: "a",
            ise: "a",
            yse: "a",
            ll: "a",
            ogue: "a",
            ence: "a",
            aeoe: "a",
            compound: "a",
          },
        },
      }),
    ).toEqual({
      spelling: {
        preferred: {
          our: "a",
          re: "a",
          ise: "a",
          yse: "a",
          ll: "a",
          ogue: "a",
          ence: "a",
          aeoe: "a",
          compound: "a",
        },
      },
    });
    expect(StyleProfileVariantsSchema.parse({ citation: {} })).toEqual({ citation: {} });
    expect(StyleProfileVariantsSchema.parse({ citation: { style: "numeric" } })).toEqual({
      citation: { style: "numeric" },
    });
    expect(StyleProfileVariantsSchema.parse({ citation: { internalConsistency: false } })).toEqual({
      citation: { internalConsistency: false },
    });
    expect(StyleProfileVariantsSchema.parse({ usage: {} })).toEqual({ usage: {} });
    expect(
      StyleProfileVariantsSchema.parse({
        usage: {
          contractions: "avoid",
          firstPerson: "allow",
          fragmentsInLists: "avoid",
          passive: "avoid",
        },
      }),
    ).toEqual({
      usage: {
        contractions: "avoid",
        firstPerson: "allow",
        fragmentsInLists: "avoid",
        passive: "avoid",
      },
    });
    expect(StyleProfileVariantsSchema.safeParse({ citation: { style: "apa" } }).success).toBe(
      false,
    );
    expect(StyleProfileVariantsSchema.safeParse({ usage: { contractions: "flag" } }).success).toBe(
      false,
    );
    expect(StyleProfileVariantsSchema.safeParse({ usage: { passive: "allow" } }).success).toBe(
      false,
    );
    expect(StyleProfileVariantsSchema.safeParse({ usage: { bogus: true } }).success).toBe(false);
    expect(StyleProfileVariantsSchema.safeParse({ citation: { bogus: true } }).success).toBe(false);
    expect(StyleProfileVariantsSchema.safeParse({ units: { bogus: true } }).success).toBe(false);
    expect(StyleProfileVariantsSchema.safeParse({ numbers: { bogus: true } }).success).toBe(false);
    expect(StyleProfileVariantsSchema.safeParse({ punctuation: { bogus: true } }).success).toBe(
      false,
    );
    expect(StyleProfileVariantsSchema.safeParse({ capitalisation: { bogus: true } }).success).toBe(
      false,
    );
    expect(StyleProfileVariantsSchema.safeParse({ abbreviations: { bogus: true } }).success).toBe(
      false,
    );
    expect(
      StyleProfileVariantsSchema.safeParse({ punctuation: { serialComma: "always" } }).success,
    ).toBe(false);
    expect(StyleProfileVariantsSchema.safeParse({ spelling: { bogus: true } }).success).toBe(false);
    expect(
      StyleProfileVariantsSchema.safeParse({ spelling: { preferred: { irregular: "a" } } }).success,
    ).toBe(false);
    expect(
      StyleProfileVariantsSchema.safeParse({ spelling: { preferred: { unknown: "a" } } }).success,
    ).toBe(false);
    expect(
      StyleProfileVariantsSchema.safeParse({ spelling: { preferred: { our: "c" } } }).success,
    ).toBe(false);
    expect(
      StyleProfileVariantsSchema.safeParse({ spelling: { exceptions: ["   "] } }).success,
    ).toBe(false);
    expect(
      StyleProfileVariantsSchema.safeParse({
        spelling: { exceptions: Array.from({ length: 201 }, (_unused, index) => `word${index}`) },
      }).success,
    ).toBe(false);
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

    const withUnits = StyleProfileSchema.parse({
      ...base,
      variants: { units: { systemMix: true } },
    });
    const projected = deterministicProfileOf(withUnits);
    expect(projected.variants).toEqual({ units: { systemMix: true } });
  });

  it("resolveVariants supplies the default view without mutating the profile", () => {
    const profile = createEmptyProfile("Resolve");
    const resolved = resolveVariants(profile);
    expect(resolved).toEqual({
      units: { internalConsistency: true, systemMix: false },
      numbers: { internalConsistency: true },
      punctuation: { serialComma: "unspecified" },
      capitalisation: { internalConsistency: true },
      abbreviations: { internalConsistency: true, firstUse: true, known: [] },
      names: { internalConsistency: true },
      spelling: { internalConsistency: true, enforceLocale: false, exceptions: [], preferred: {} },
      citation: { style: "none", internalConsistency: true },
      usage: {
        contractions: "unspecified",
        firstPerson: "unspecified",
        fragmentsInLists: "unspecified",
        passive: "unspecified",
      },
    });

    const sparse = StyleProfileSchema.parse({
      ...profile,
      variants: { units: { internalConsistency: false }, numbers: { internalConsistency: false } },
    });
    const view = resolveVariants(sparse);
    expect(view).toEqual({
      units: { internalConsistency: false, systemMix: false },
      numbers: { internalConsistency: false },
      punctuation: { serialComma: "unspecified" },
      capitalisation: { internalConsistency: true },
      abbreviations: { internalConsistency: true, firstUse: true, known: [] },
      names: { internalConsistency: true },
      spelling: { internalConsistency: true, enforceLocale: false, exceptions: [], preferred: {} },
      citation: { style: "none", internalConsistency: true },
      usage: {
        contractions: "unspecified",
        firstPerson: "unspecified",
        fragmentsInLists: "unspecified",
        passive: "unspecified",
      },
    });
    expect(view).not.toBe(sparse.variants);
    expect(JSON.stringify(sparse.variants)).toBe(
      '{"units":{"internalConsistency":false},"numbers":{"internalConsistency":false}}',
    );

    const punctuation = StyleProfileSchema.parse({
      ...profile,
      variants: { punctuation: { serialComma: "serial" } },
    });
    expect(resolveVariants(punctuation).punctuation).toEqual({ serialComma: "serial" });
    expect(
      resolveVariants({ variants: { punctuation: { serialComma: "nonSerial" } } }).punctuation,
    ).toEqual({ serialComma: "nonSerial" });
    expect(resolveVariants({ variants: { punctuation: {} } }).punctuation).toEqual({
      serialComma: "unspecified",
    });

    const capitalisation = StyleProfileSchema.parse({
      ...profile,
      variants: { capitalisation: { internalConsistency: false } },
    });
    expect(resolveVariants(capitalisation).capitalisation).toEqual({ internalConsistency: false });
    expect(resolveVariants({ variants: { capitalisation: {} } }).capitalisation).toEqual({
      internalConsistency: true,
    });

    const abbreviations = StyleProfileSchema.parse({
      ...profile,
      variants: { abbreviations: { internalConsistency: false } },
    });
    expect(resolveVariants(abbreviations).abbreviations).toEqual({
      internalConsistency: false,
      firstUse: true,
      known: [],
    });
    expect(resolveVariants({ variants: { abbreviations: {} } }).abbreviations).toEqual({
      internalConsistency: true,
      firstUse: true,
      known: [],
    });

    const spelling = StyleProfileSchema.parse({
      ...profile,
      variants: {
        spelling: {
          internalConsistency: false,
          enforceLocale: true,
          exceptions: ["Colour"],
          preferred: { our: "a" },
        },
      },
    });
    expect(resolveVariants(spelling).spelling).toEqual({
      internalConsistency: false,
      enforceLocale: true,
      exceptions: ["Colour"],
      preferred: { our: "a" },
    });
    expect(resolveVariants({ variants: { spelling: {} } }).spelling).toEqual({
      internalConsistency: true,
      enforceLocale: false,
      exceptions: [],
      preferred: {},
    });

    const citation = StyleProfileSchema.parse({
      ...profile,
      variants: { citation: { style: "numeric", internalConsistency: false } },
    });
    expect(resolveVariants(citation).citation).toEqual({
      style: "numeric",
      internalConsistency: false,
    });
    expect(resolveVariants({ variants: { citation: {} } }).citation).toEqual({
      style: "none",
      internalConsistency: true,
    });

    const usage = StyleProfileSchema.parse({
      ...profile,
      variants: {
        usage: {
          contractions: "avoid",
          firstPerson: "allow",
          fragmentsInLists: "avoid",
          passive: "avoid",
        },
      },
    });
    expect(resolveVariants(usage).usage).toEqual({
      contractions: "avoid",
      firstPerson: "allow",
      fragmentsInLists: "avoid",
      passive: "avoid",
    });
    expect(resolveVariants({ variants: { usage: {} } }).usage).toEqual({
      contractions: "unspecified",
      firstPerson: "unspecified",
      fragmentsInLists: "unspecified",
      passive: "unspecified",
    });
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
    expect(pruneStyleProfileVariants({ units: {} })).toBeUndefined();
    expect(pruneStyleProfileVariants({ numbers: {} })).toBeUndefined();
    expect(pruneStyleProfileVariants({ punctuation: {} })).toBeUndefined();
    expect(pruneStyleProfileVariants({ capitalisation: {} })).toBeUndefined();
    expect(pruneStyleProfileVariants({ abbreviations: {} })).toBeUndefined();
    expect(pruneStyleProfileVariants({ spelling: {} })).toBeUndefined();
    expect(pruneStyleProfileVariants({ citation: {} })).toBeUndefined();
    expect(pruneStyleProfileVariants({ usage: {} })).toBeUndefined();
    expect(pruneStyleProfileVariants({ usage: { contractions: "avoid" } })).toEqual({
      usage: { contractions: "avoid" },
    });
    expect(pruneStyleProfileVariants({ citation: { style: "numeric" } })).toEqual({
      citation: { style: "numeric" },
    });
    expect(
      pruneStyleProfileVariants({ spelling: { exceptions: [], preferred: {} } }),
    ).toBeUndefined();
    expect(pruneStyleProfileVariants({ units: { systemMix: true } })).toEqual({
      units: { systemMix: true },
    });
    expect(pruneStyleProfileVariants({ punctuation: { serialComma: "serial" } })).toEqual({
      punctuation: { serialComma: "serial" },
    });
    expect(pruneStyleProfileVariants({ spelling: { preferred: { our: "a" } } })).toEqual({
      spelling: { preferred: { our: "a" } },
    });
  });

  it("reads defaults and writes sparse settings, deleting fields at default", () => {
    const setting = { section: "units", field: "systemMix", defaultValue: false };
    expect(readVariantValue(undefined, setting)).toBe(false);
    expect(writeVariantValue(undefined, setting, false)).toBeUndefined();
    const mixed = writeVariantValue(undefined, setting, true);
    expect(mixed).toEqual({ units: { systemMix: true } });
    expect(readVariantValue(mixed, setting)).toBe(true);
    expect(writeVariantValue(mixed, setting, false)).toBeUndefined();

    const consistency = { section: "units", field: "internalConsistency", defaultValue: true };
    expect(writeVariantValue(mixed, consistency, true)).toEqual(mixed);
    expect(writeVariantValue(mixed, consistency, false)).toEqual({
      units: { internalConsistency: false, systemMix: true },
    });

    const serial = { section: "punctuation", field: "serialComma", defaultValue: "unspecified" };
    expect(readVariantValue(undefined, serial)).toBe("unspecified");
    expect(writeVariantValue(undefined, serial, "unspecified")).toBeUndefined();
    const chosen = writeVariantValue(undefined, serial, "serial");
    expect(chosen).toEqual({ punctuation: { serialComma: "serial" } });
    expect(readVariantValue(chosen, serial)).toBe("serial");
    expect(writeVariantValue(chosen, serial, "unspecified")).toBeUndefined();

    const casing = { section: "capitalisation", field: "internalConsistency", defaultValue: true };
    expect(readVariantValue(undefined, casing)).toBe(true);
    expect(writeVariantValue(undefined, casing, true)).toBeUndefined();
    const off = writeVariantValue(undefined, casing, false);
    expect(off).toEqual({ capitalisation: { internalConsistency: false } });
    expect(readVariantValue(off, casing)).toBe(false);
    expect(writeVariantValue(off, casing, true)).toBeUndefined();

    const abbreviations = {
      section: "abbreviations",
      field: "internalConsistency",
      defaultValue: true,
    };
    expect(readVariantValue(undefined, abbreviations)).toBe(true);
    expect(writeVariantValue(undefined, abbreviations, true)).toBeUndefined();
    const abbreviationsOff = writeVariantValue(undefined, abbreviations, false);
    expect(abbreviationsOff).toEqual({ abbreviations: { internalConsistency: false } });
    expect(readVariantValue(abbreviationsOff, abbreviations)).toBe(false);
    expect(writeVariantValue(abbreviationsOff, abbreviations, true)).toBeUndefined();

    const spellingToggle = {
      section: "spelling",
      field: "internalConsistency",
      defaultValue: true,
    };
    expect(readVariantValue(undefined, spellingToggle)).toBe(true);
    expect(writeVariantValue(undefined, spellingToggle, true)).toBeUndefined();
    const spellingOff = writeVariantValue(undefined, spellingToggle, false);
    expect(spellingOff).toEqual({ spelling: { internalConsistency: false } });
    expect(writeVariantValue(spellingOff, spellingToggle, true)).toBeUndefined();

    const spellingList = { section: "spelling", field: "exceptions" };
    expect(readVariantStringList(undefined, spellingList)).toEqual([]);
    expect(
      readVariantStringList(
        castVariants({ spelling: { exceptions: ["Colour", 7] } }),
        spellingList,
      ),
    ).toEqual(["Colour"]);
    expect(writeVariantStringList(undefined, spellingList, [])).toBeUndefined();
    const listed = writeVariantStringList(undefined, spellingList, [" Colour ", ""]);
    expect(listed).toEqual({ spelling: { exceptions: ["Colour"] } });
    expect(readVariantStringList(listed, spellingList)).toEqual(["Colour"]);
    expect(writeVariantStringList(listed, spellingList, [])).toBeUndefined();

    const spellingPreferred = { section: "spelling", field: "preferred" };
    expect(readVariantPreferenceMap(undefined, spellingPreferred)).toEqual({});
    expect(
      readVariantPreferenceMap({ spelling: { preferred: { our: "a" } } }, spellingPreferred),
    ).toEqual({ our: "a" });
    expect(writeVariantPreference(undefined, spellingPreferred, "our", "")).toBeUndefined();
    const preferred = writeVariantPreference(undefined, spellingPreferred, "our", "a");
    expect(preferred).toEqual({ spelling: { preferred: { our: "a" } } });
    expect(readVariantPreferenceMap(preferred, spellingPreferred)).toEqual({ our: "a" });
    expect(writeVariantPreference(preferred, spellingPreferred, "our", "")).toBeUndefined();

    const citationStyle = { section: "citation", field: "style", defaultValue: "none" };
    expect(readVariantValue(undefined, citationStyle)).toBe("none");
    expect(writeVariantValue(undefined, citationStyle, "none")).toBeUndefined();
    const citationChosen = writeVariantValue(undefined, citationStyle, "author-date");
    expect(citationChosen).toEqual({ citation: { style: "author-date" } });
    expect(readVariantValue(citationChosen, citationStyle)).toBe("author-date");
    expect(writeVariantValue(citationChosen, citationStyle, "none")).toBeUndefined();

    const contractions = { section: "usage", field: "contractions", defaultValue: "unspecified" };
    expect(readVariantValue(undefined, contractions)).toBe("unspecified");
    expect(writeVariantValue(undefined, contractions, "unspecified")).toBeUndefined();
    const avoided = writeVariantValue(undefined, contractions, "avoid");
    expect(avoided).toEqual({ usage: { contractions: "avoid" } });
    expect(readVariantValue(avoided, contractions)).toBe("avoid");
    expect(writeVariantValue(avoided, contractions, "unspecified")).toBeUndefined();
  });
});
