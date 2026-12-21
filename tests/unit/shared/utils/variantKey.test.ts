import { describe, expect, it } from "vitest";
import {
  VARIANT_FAMILIES,
  VARIANT_KEY_ENTRIES,
  variantKey,
  type VariantFamily,
} from "../../../../src/shared/utils/variantKey";

const ALL = [...VARIANT_FAMILIES];

describe("shared variantKey map", () => {
  it("is closed: unknown or empty surfaces produce no key", () => {
    expect(variantKey("", ALL)).toBeNull();
    expect(variantKey("   ", ALL)).toBeNull();
    expect(variantKey("unlisted-word", ALL)).toBeNull();
    expect(variantKey("programme", ALL)).toBeNull();
    expect(variantKey("licence", ALL)).toBeNull();
    expect(variantKey("license", ALL)).toBeNull();
    expect(variantKey("tyre", ALL)).toBeNull();
    expect(variantKey("tire", ALL)).toBeNull();
    expect(variantKey("cheque", ALL)).toBeNull();
    expect(variantKey("check", ALL)).toBeNull();
  });

  it("maps proven spelling and compound pairs to one key", () => {
    expect(variantKey("organization", ALL)).toBe(variantKey("organisation", ALL));
    expect(variantKey("organization", ALL)).toBe("spelling:organization");
    expect(variantKey("analyze", ALL)).toBe(variantKey("analyse", ALL));
    expect(variantKey("email", ALL)).toBe(variantKey("e-mail", ALL));
    expect(variantKey("website", ALL)).toBe(variantKey("web site", ALL));
    expect(variantKey("cooperate", ALL)).toBe(variantKey("co-operate", ALL));
  });

  it("folds case only inside the closed map", () => {
    expect(variantKey("Organisation", ALL)).toBe(variantKey("organization", ALL));
    expect(variantKey("ORGANIZATION", ALL)).toBe(variantKey("organisation", ALL));
    expect(variantKey("Organisation", ["spelling"])).toBe("spelling:organization");
    expect(variantKey("organisational", ALL)).toBeNull();
  });

  it("requires the owning family to be enabled", () => {
    expect(variantKey("organization", ["spelling"])).toBe("spelling:organization");
    expect(variantKey("organization", ["units"])).toBeNull();
    expect(variantKey("km", ["units"])).toBe("units:kilometre");
    expect(variantKey("km", ["spelling"])).toBeNull();
    expect(variantKey("km", ALL)).toBe(variantKey("kilometres", ALL));
    expect(variantKey("km", ALL)).toBe(variantKey("kilometers", ALL));
  });

  it("covers every family with at least one owned entry", () => {
    const owners = new Set(VARIANT_KEY_ENTRIES.map((entry) => entry.family));
    expect([...owners].sort()).toEqual([...VARIANT_FAMILIES].sort());
    VARIANT_FAMILIES.forEach((family: VariantFamily) => {
      expect(owners.has(family)).toBe(true);
    });
  });

  it("declares unique keys, valid owners and no duplicate surface claims", () => {
    const keys = new Set<string>();
    const surfaces = new Map<string, string>();
    VARIANT_KEY_ENTRIES.forEach((entry) => {
      expect(keys.has(entry.key)).toBe(false);
      keys.add(entry.key);
      expect(VARIANT_FAMILIES).toContain(entry.family);
      expect(entry.key.startsWith(`${entry.family}:`)).toBe(true);
      expect(entry.surfaces.length).toBeGreaterThan(0);
      entry.surfaces.forEach((surface) => {
        const normalized = surface.trim().toLowerCase();
        expect(normalized.length).toBeGreaterThan(0);
        const owner = surfaces.get(normalized);
        expect(
          owner,
          `${surface} claimed by ${owner ?? "nobody"} and ${entry.key}`,
        ).toBeUndefined();
        surfaces.set(normalized, entry.key);
      });
    });
  });

  it("maps the non-spelling families to their own keys", () => {
    expect(variantKey("Internet", ["capitalisation"])).toBe(
      variantKey("internet", ["capitalisation"]),
    );
    expect(variantKey("e.g.", ["abbreviations"])).toBe(variantKey("eg", ["abbreviations"]));
    expect(variantKey("...", ["typography"])).toBe(variantKey("\u2026", ["typography"]));
    expect(variantKey("--", ["typography"])).toBe(variantKey("\u2014", ["typography"]));
    expect(variantKey("percent", ["numbers"])).toBe(variantKey("per cent", ["numbers"]));
    expect(variantKey("percent", ["numbers"])).toBe(variantKey("%", ["numbers"]));
    expect(variantKey("et al.", ["citation"])).toBe(variantKey("et al", ["citation"]));
    expect(variantKey("do not", ["usage"])).toBe(variantKey("don't", ["usage"]));
    expect(variantKey("do not", ["spelling"])).toBeNull();
  });
});
