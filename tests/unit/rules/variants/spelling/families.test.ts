import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AEOE_ENDINGS,
  applySpellingCase,
  buildSpellingMap,
  ENCE_ENDINGS,
  ISE_ENDINGS,
  LL_ENDINGS,
  OGUE_ENDINGS,
  OUR_ENDINGS,
  RE_ENDINGS,
  SPELLING_FAMILY_ENDINGS,
  SPELLING_FAMILY_NAMES,
  SPELLING_FORM_LABELS,
  spellingFamilyOfGroupKey,
  YSE_ENDINGS,
  type SpellingStem,
} from "../../../../../src/rules/variants/spelling/families";
import { COMPOUND_PAIRS } from "../../../../../src/rules/variants/spelling/compounds";
import { SPELLING_SURFACES } from "../../../../../src/rules/variants/spelling/findSpellingVariants";
import { IRREGULAR_PAIRS } from "../../../../../src/rules/variants/spelling/irregularPairs";
import { ISE_STEMS } from "../../../../../src/rules/variants/spelling/stemsIse";
import {
  AEOE_STEMS,
  ENCE_STEMS,
  LL_STEMS,
  OGUE_STEMS,
  RE_STEMS,
  YSE_STEMS,
} from "../../../../../src/rules/variants/spelling/stemsOther";
import { OUR_STEMS } from "../../../../../src/rules/variants/spelling/stemsOur";
import {
  SPELLING_PREFERENCE_FAMILIES,
  type SpellingFamily,
} from "../../../../../src/core/domain/StyleProfileVariants";
import { VARIANT_KEY_ENTRIES } from "../../../../../src/shared/utils/variantKey";

const ALL_FAMILIES: readonly SpellingFamily[] = [
  "our",
  "re",
  "ise",
  "yse",
  "ll",
  "ogue",
  "ence",
  "aeoe",
  "compound",
];

describe("closed spelling lexicon", () => {
  it("declares the explicit endings for every suffix family", () => {
    expect(OUR_ENDINGS.map((ending) => [ending.a, ending.b])).toEqual([
      ["our", "or"],
      ["ours", "ors"],
      ["oured", "ored"],
      ["ouring", "oring"],
    ]);
    expect(RE_ENDINGS.map((ending) => [ending.a, ending.b])).toEqual([
      ["re", "er"],
      ["res", "ers"],
      ["red", "ered"],
      ["ring", "ering"],
    ]);
    expect(ISE_ENDINGS.map((ending) => [ending.a, ending.b])).toEqual([
      ["ise", "ize"],
      ["ised", "ized"],
      ["ises", "izes"],
      ["ising", "izing"],
      ["isation", "ization"],
      ["isations", "izations"],
      ["iser", "izer"],
      ["isers", "izers"],
    ]);
    expect(YSE_ENDINGS.map((ending) => [ending.a, ending.b])).toEqual([
      ["yse", "yze"],
      ["ysed", "yzed"],
      ["yses", "yzes"],
      ["ysing", "yzing"],
      ["yser", "yzer"],
      ["ysers", "yzers"],
    ]);
    expect(LL_ENDINGS.map((ending) => [ending.a, ending.b])).toEqual([
      ["lled", "led"],
      ["lling", "ling"],
      ["ller", "ler"],
      ["llers", "lers"],
    ]);
    expect(OGUE_ENDINGS.map((ending) => [ending.a, ending.b])).toEqual([
      ["ogue", "og"],
      ["ogues", "ogs"],
    ]);
    expect(ENCE_ENDINGS.map((ending) => [ending.a, ending.b])).toEqual([
      ["ence", "ense"],
      ["ences", "enses"],
    ]);
    expect(AEOE_ENDINGS).toEqual([]);
    ALL_FAMILIES.forEach((family) => {
      expect(SPELLING_FAMILY_ENDINGS[family] ?? []).toBeDefined();
    });
    expect(SPELLING_FAMILY_ENDINGS.compound).toEqual([]);
  });

  it("builds one symmetric map where every entry round-trips to its counterpart", () => {
    const surfaces = [...SPELLING_SURFACES.entries()];
    expect(surfaces.length).toBeGreaterThan(700);
    surfaces.forEach(([surface, entry]) => {
      expect(surface).toBe(surface.toLowerCase());
      const counterpart = SPELLING_SURFACES.get(entry.counterpart);
      expect(counterpart, `${surface} -> ${entry.counterpart}`).toBeDefined();
      expect(counterpart?.groupKey).toBe(entry.groupKey);
      expect(counterpart?.family).toBe(entry.family);
      expect(counterpart?.counterpart).toBe(surface);
      expect(counterpart?.formId).not.toBe(entry.formId);
      expect(entry.counterpart).not.toBe(surface);
      expect(entry.groupKey.startsWith(`spelling:${entry.family}:`)).toBe(true);
    });
  });

  it("rejects duplicate surfaces in the closed map", () => {
    const withOur = (
      our: readonly SpellingStem[],
    ): Record<SpellingFamily, readonly SpellingStem[]> => ({
      our,
      re: [],
      ise: [],
      yse: [],
      ll: [],
      ogue: [],
      ence: [],
      aeoe: [],
      compound: [],
    });
    const duplicate: readonly SpellingStem[] = [
      { key: "one", stem: "col" },
      { key: "two", stem: "col" },
    ];
    expect(() => buildSpellingMap(withOur(duplicate), [], [])).toThrow(
      /Duplicate spelling surface/,
    );
    expect(() =>
      buildSpellingMap(withOur([{ key: "one", stem: "col" }]), COMPOUND_PAIRS, [
        { key: "dup", a: "alpha", b: "beta" },
      ]),
    ).not.toThrow();
    expect(() =>
      buildSpellingMap(withOur([{ key: "one", stem: "col" }]), COMPOUND_PAIRS, [
        { key: "dup", a: "colour", b: "color" },
      ]),
    ).toThrow(/Duplicate spelling surface/);
  });

  it("admits only both-standard pairs and excludes technical, unit and meaning-changing ones", () => {
    const excluded = [
      "program",
      "programme",
      "disk",
      "dialog",
      "analog",
      "practice",
      "practise",
      "licence",
      "license",
      "tyre",
      "tire",
      "kerb",
      "curb",
      "draught",
      "draft",
      "cheque",
      "check",
      "metre",
      "meter",
      "litre",
      "liter",
      "resign",
      "re-sign",
      "recover",
      "re-cover",
      "coop",
      "co-op",
    ];
    excluded.forEach((surface) => {
      expect(SPELLING_SURFACES.has(surface), surface).toBe(false);
    });
    COMPOUND_PAIRS.forEach((pair) => {
      expect(SPELLING_SURFACES.get(pair.a)?.family).toBe("compound");
      expect(SPELLING_SURFACES.get(pair.b)?.family).toBe("compound");
    });
    IRREGULAR_PAIRS.forEach((pair) => {
      const entry = SPELLING_SURFACES.get(pair.a);
      expect(entry?.family).toBe("irregular");
      expect(entry?.counterpart).toBe(pair.b);
      expect((SPELLING_PREFERENCE_FAMILIES as readonly string[]).includes("irregular")).toBe(false);
    });
  });

  it("generates every declared stem ending into the map", () => {
    const stemsByFamily: Readonly<Record<SpellingFamily, readonly SpellingStem[]>> = {
      our: OUR_STEMS,
      re: RE_STEMS,
      ise: ISE_STEMS,
      yse: YSE_STEMS,
      ll: LL_STEMS,
      ogue: OGUE_STEMS,
      ence: ENCE_STEMS,
      aeoe: AEOE_STEMS,
      compound: [],
    };
    ALL_FAMILIES.forEach((family) => {
      (stemsByFamily[family] ?? []).forEach((stem) => {
        const endings = stem.endings ?? SPELLING_FAMILY_ENDINGS[family] ?? [];
        expect(endings.length, `${family}:${stem.key}`).toBeGreaterThan(0);
        endings.forEach((ending) => {
          const a = `${stem.stem}${ending.a}`.toLowerCase();
          const b = `${stem.stem}${ending.b}`.toLowerCase();
          expect(SPELLING_SURFACES.get(a)?.groupKey, a).toBe(`spelling:${family}:${stem.key}`);
          expect(SPELLING_SURFACES.get(b)?.groupKey, b).toBe(`spelling:${family}:${stem.key}`);
          expect(SPELLING_SURFACES.get(a)?.formId).toBe("a");
          expect(SPELLING_SURFACES.get(b)?.formId).toBe("b");
        });
      });
    });
  });

  it("recognises every spelling surface owned by the shared variant key map", () => {
    const entries = VARIANT_KEY_ENTRIES.filter((entry) => entry.family === "spelling");
    expect(entries.length).toBeGreaterThan(20);
    entries.forEach((entry) => {
      const groupKeys = new Set(
        entry.surfaces.map((surface) => {
          const mapped = SPELLING_SURFACES.get(surface.trim().toLowerCase());
          expect(mapped, `${entry.key}: ${surface}`).toBeDefined();
          expect(SPELLING_SURFACES.has(mapped?.counterpart ?? ""), entry.key).toBe(true);
          return mapped?.groupKey;
        }),
      );
      expect(groupKeys.size, entry.key).toBe(1);
    });
  });

  it("preserves lower, Capitalised and UPPER case when rendering a counterpart", () => {
    expect(applySpellingCase("colour", "color")).toBe("color");
    expect(applySpellingCase("Colour", "color")).toBe("Color");
    expect(applySpellingCase("COLOUR", "color")).toBe("COLOR");
    expect(applySpellingCase("cOlour", "color")).toBe("color");
    expect(applySpellingCase("e-mail", "email")).toBe("email");
    expect(applySpellingCase("E-mail", "email")).toBe("Email");
    expect(applySpellingCase("E-MAIL", "email")).toBe("EMAIL");
    expect(applySpellingCase("---", "color")).toBe("color");
  });

  it("derives the family from a group key and exposes closed labels", () => {
    expect(spellingFamilyOfGroupKey("spelling:our:color")).toBe("our");
    expect(spellingFamilyOfGroupKey("spelling:compound:email")).toBe("compound");
    expect(spellingFamilyOfGroupKey("spelling:irregular:grey")).toBe("irregular");
    expect(spellingFamilyOfGroupKey("other")).toBe("");
    ALL_FAMILIES.forEach((family) => {
      expect(SPELLING_FORM_LABELS[family]?.a.length ?? 0).toBeGreaterThan(0);
      expect(SPELLING_FORM_LABELS[family]?.b.length ?? 0).toBeGreaterThan(0);
      expect(SPELLING_FAMILY_NAMES[family]?.length ?? 0).toBeGreaterThan(0);
    });
    expect(SPELLING_FORM_LABELS.irregular?.b).toBe("Second spelling");
  });

  it("keeps every spelling module at or below 300 lines", () => {
    const directory = resolve(process.cwd(), "src/rules/variants/spelling");
    const files = readdirSync(directory).filter((file) => file.endsWith(".ts"));
    expect(files.length).toBeGreaterThan(5);
    files.forEach((file) => {
      const lines = readFileSync(join(directory, file), "utf8").trimEnd().split("\n").length;
      expect(lines, file).toBeLessThanOrEqual(300);
    });
  });
});
