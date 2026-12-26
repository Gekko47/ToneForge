/**
 * Closed spelling and hyphenation/compound lexicon contracts (Batch 27 / R:B2.2, S1b).
 *
 * Admission criteria for every entry: both forms are standard in a major English
 * variety, have identical meaning and part of speech, are not unit names (units
 * belong to S6), are not technical terms where one form is a different concept,
 * and are not noun/verb-alternating pairs. Excluded pairs are listed and tested
 * in `tests/unit/rules/variants/spelling/families.test.ts`.
 */
import type { SpellingFamily } from "../../../core/domain/StyleProfileVariants";

export interface SpellingSuffixPair {
  readonly a: string;
  readonly b: string;
}

export interface SpellingStem {
  /** Lexeme key shared by every ending in this group. */
  readonly key: string;
  /** Common prefix the suffix pair is appended to. */
  readonly stem: string;
  /** Optional family-specific suffix pairs for this stem. */
  readonly endings?: readonly SpellingSuffixPair[];
}

export interface SpellingPair {
  readonly key: string;
  readonly a: string;
  readonly b: string;
}

export type SpellingLexicalFamily = SpellingFamily | "irregular" | "trade";

export interface SpellingMapEntry {
  readonly family: SpellingLexicalFamily;
  readonly groupKey: string;
  readonly formId: "a" | "b";
  readonly counterpart: string;
}

export const OUR_ENDINGS: readonly SpellingSuffixPair[] = [
  { a: "our", b: "or" },
  { a: "ours", b: "ors" },
  { a: "oured", b: "ored" },
  { a: "ouring", b: "oring" },
];

export const RE_ENDINGS: readonly SpellingSuffixPair[] = [
  { a: "re", b: "er" },
  { a: "res", b: "ers" },
  { a: "red", b: "ered" },
  { a: "ring", b: "ering" },
];

export const ISE_ENDINGS: readonly SpellingSuffixPair[] = [
  { a: "ise", b: "ize" },
  { a: "ised", b: "ized" },
  { a: "ises", b: "izes" },
  { a: "ising", b: "izing" },
  { a: "isation", b: "ization" },
  { a: "isations", b: "izations" },
  { a: "iser", b: "izer" },
  { a: "isers", b: "izers" },
];

export const YSE_ENDINGS: readonly SpellingSuffixPair[] = [
  { a: "yse", b: "yze" },
  { a: "ysed", b: "yzed" },
  { a: "yses", b: "yzes" },
  { a: "ysing", b: "yzing" },
  { a: "yser", b: "yzer" },
  { a: "ysers", b: "yzers" },
];

export const LL_ENDINGS: readonly SpellingSuffixPair[] = [
  { a: "lled", b: "led" },
  { a: "lling", b: "ling" },
  { a: "ller", b: "ler" },
  { a: "llers", b: "lers" },
];

export const OGUE_ENDINGS: readonly SpellingSuffixPair[] = [
  { a: "ogue", b: "og" },
  { a: "ogues", b: "ogs" },
];

export const ENCE_ENDINGS: readonly SpellingSuffixPair[] = [
  { a: "ence", b: "ense" },
  { a: "ences", b: "enses" },
];

export const AEOE_ENDINGS: readonly SpellingSuffixPair[] = [];

export const SPELLING_FAMILY_ENDINGS: Readonly<
  Record<SpellingFamily, readonly SpellingSuffixPair[]>
> = {
  our: OUR_ENDINGS,
  re: RE_ENDINGS,
  ise: ISE_ENDINGS,
  yse: YSE_ENDINGS,
  ll: LL_ENDINGS,
  ogue: OGUE_ENDINGS,
  ence: ENCE_ENDINGS,
  aeoe: AEOE_ENDINGS,
  compound: [],
};

/** Closed form labels for one preference family. */
export const SPELLING_FORM_LABELS: Readonly<
  Record<string, { readonly a: string; readonly b: string }>
> = {
  our: { a: "British -our spelling", b: "American -or spelling" },
  re: { a: "British -re spelling", b: "American -er spelling" },
  ise: { a: "British -ise spelling", b: "American -ize spelling" },
  yse: { a: "British -yse spelling", b: "American -yze spelling" },
  ll: { a: "Doubled -ll spelling", b: "Single -l spelling" },
  ogue: { a: "British -ogue spelling", b: "American -og spelling" },
  ence: { a: "British -ence spelling", b: "American -ense spelling" },
  aeoe: { a: "British ae/oe spelling", b: "American e spelling" },
  compound: { a: "Joined spelling", b: "Hyphenated or spaced spelling" },
  irregular: { a: "First spelling", b: "Second spelling" },
};

export const SPELLING_FAMILY_NAMES: Readonly<Record<string, string>> = {
  our: "-our / -or",
  re: "-re / -er",
  ise: "-ise / -ize",
  yse: "-yse / -yze",
  ll: "doubled -l",
  ogue: "-ogue / -og",
  ence: "-ence / -ense",
  aeoe: "ae/oe / e",
  compound: "hyphenation",
  irregular: "irregular",
  trade: "hyphenation",
};

/** Apply the source token's case pattern to a lowercase counterpart. */
export function applySpellingCase(source: string, counterpart: string): string {
  const letters = source.replace(/[^A-Za-z]/g, "");
  if (letters.length === 0) return counterpart;
  if (letters === letters.toLowerCase()) return counterpart.toLowerCase();
  if (letters === letters.toUpperCase()) return counterpart.toUpperCase();
  if (/^[A-Z]/u.test(source) && /[a-z]/u.test(source)) {
    return `${counterpart.charAt(0).toUpperCase()}${counterpart.slice(1).toLowerCase()}`;
  }
  return counterpart;
}

export function spellingFamilyOfGroupKey(groupKey: string): string {
  return groupKey.split(":")[1] ?? "";
}

function addEntries(
  map: Map<string, SpellingMapEntry>,
  family: SpellingLexicalFamily,
  groupKey: string,
  surfaceA: string,
  surfaceB: string,
): void {
  const keyA = surfaceA.toLowerCase();
  const keyB = surfaceB.toLowerCase();
  if (map.has(keyA) || map.has(keyB)) {
    throw new Error(`Duplicate spelling surface in the closed lexicon: ${keyA} / ${keyB}`);
  }
  map.set(keyA, { family, groupKey, formId: "a", counterpart: keyB });
  map.set(keyB, { family, groupKey, formId: "b", counterpart: keyA });
}

/** Build the one load-time map from stems × endings plus compound/irregular pairs. */
export function buildSpellingMap(
  stemsByFamily: Readonly<Record<SpellingFamily, readonly SpellingStem[]>>,
  compounds: readonly SpellingPair[],
  irregular: readonly SpellingPair[],
  trade: readonly SpellingPair[] = [],
): ReadonlyMap<string, SpellingMapEntry> {
  const map = new Map<string, SpellingMapEntry>();
  (Object.keys(stemsByFamily) as SpellingFamily[]).forEach((family) => {
    const defaultEndings = SPELLING_FAMILY_ENDINGS[family];
    stemsByFamily[family].forEach((stem) => {
      const endings = stem.endings ?? defaultEndings;
      endings.forEach((ending) => {
        addEntries(
          map,
          family,
          `spelling:${family}:${stem.key}`,
          `${stem.stem}${ending.a}`,
          `${stem.stem}${ending.b}`,
        );
      });
    });
  });
  compounds.forEach((pair) => {
    addEntries(map, "compound", `spelling:compound:${pair.key}`, pair.a, pair.b);
  });
  irregular.forEach((pair) => {
    addEntries(map, "irregular", `spelling:irregular:${pair.key}`, pair.a, pair.b);
  });
  trade.forEach((pair) => {
    addEntries(map, "trade", `spelling:trade:${pair.key}`, pair.a, pair.b);
  });
  return map;
}
