/**
 * Closed unit lexicon and scanner for the units variant family (Batch 20).
 *
 * Surfaces shared with the closed variant map come from `shared/utils/variantKey`
 * (one owner, no duplicate surface list); only the metric/imperial units that
 * map does not carry are added here, so system mixing can be classified.
 * Compound units (`m/s`, `kg·m`) are skipped rather than guessed at.
 */
import { VARIANT_KEY_ENTRIES } from "../../shared/utils/variantKey";
import { CURRENCY_CODES, CURRENCY_SYMBOL_CHARS } from "./numberDateText";
import type { VariantScanner } from "./types";

export interface UnitSurface {
  readonly surface: string;
  readonly lower: string;
  readonly isSymbol: boolean;
  readonly spellingForm: string;
}

export interface UnitDefinition {
  readonly unitKey: string;
  readonly system: "metric" | "imperial";
  readonly symbol: string;
  readonly symbols: readonly string[];
  readonly surfaces: readonly string[];
  readonly named: string;
  readonly spellings: readonly string[];
}

function spellingForm(surface: string): string {
  const lower = surface.toLowerCase();
  const exceptions: Readonly<Record<string, string>> = {
    celsius: "celsius",
    feet: "foot",
    inches: "inch",
    lbs: "lb",
  };
  if (exceptions[lower] !== undefined) return exceptions[lower]!;
  return lower.length > 3 && lower.endsWith("s") ? lower.slice(0, -1) : lower;
}

function sharedSurfaces(unitKey: string): readonly string[] {
  const entry = VARIANT_KEY_ENTRIES.find((candidate) => candidate.key === `units:${unitKey}`);
  return entry?.surfaces ?? [];
}

function sharedDefinition(
  unitKey: string,
  symbol: string,
  system: "metric" | "imperial" = "metric",
): UnitDefinition {
  const surfaces = sharedSurfaces(unitKey);
  const spellings = surfaces
    .filter((surface) => surface.toLowerCase() !== symbol.toLowerCase())
    .map(spellingForm);
  const named = surfaces.find(
    (surface) =>
      surface.toLowerCase() !== symbol.toLowerCase() &&
      !(surface.toLowerCase().endsWith("s") && surface.toLowerCase() !== "celsius"),
  );
  return {
    unitKey,
    system,
    symbol,
    symbols: [symbol],
    surfaces,
    named: named ?? unitKey,
    spellings: [...new Set(spellings)],
  };
}

function extraDefinition(
  unitKey: string,
  system: "metric" | "imperial",
  symbol: string,
  symbols: readonly string[],
  surfaces: readonly string[],
  named: string,
): UnitDefinition {
  return {
    unitKey,
    system,
    symbol,
    symbols,
    surfaces,
    named,
    spellings: [...new Set(surfaces.filter((s) => !symbols.includes(s)).map(spellingForm))],
  };
}

const UNIT_DEFINITIONS: readonly UnitDefinition[] = [
  sharedDefinition("kilometre", "km"),
  sharedDefinition("metre", "m"),
  sharedDefinition("centimetre", "cm"),
  sharedDefinition("millimetre", "mm"),
  sharedDefinition("kilogram", "kg"),
  sharedDefinition("gram", "g"),
  sharedDefinition("milligram", "mg"),
  sharedDefinition("litre", "l"),
  sharedDefinition("celsius", "\u00b0C"),
  extraDefinition(
    "millilitre",
    "metric",
    "ml",
    ["ml"],
    ["ml", "millilitre", "milliliter", "millilitres", "milliliters"],
    "millilitre",
  ),
  extraDefinition("tonne", "metric", "t", ["t"], ["t", "tonne", "tonnes"], "tonne"),
  extraDefinition("mile", "imperial", "mi", ["mi"], ["mi", "mile", "miles"], "mile"),
  extraDefinition("yard", "imperial", "yd", ["yd"], ["yd", "yard", "yards"], "yard"),
  extraDefinition("foot", "imperial", "ft", ["ft"], ["ft", "foot", "feet"], "foot"),
  extraDefinition("inch", "imperial", "inch", ["inch"], ["inch", "inches"], "inch"),
  extraDefinition(
    "pound",
    "imperial",
    "lb",
    ["lb", "lbs"],
    ["lb", "lbs", "pound", "pounds"],
    "pound",
  ),
  extraDefinition("ounce", "imperial", "oz", ["oz"], ["oz", "ounce", "ounces"], "ounce"),
  extraDefinition("gallon", "imperial", "gal", ["gal"], ["gal", "gallon", "gallons"], "gallon"),
  extraDefinition(
    "fahrenheit",
    "imperial",
    "\u00b0F",
    ["\u00b0F"],
    ["\u00b0F", "fahrenheit"],
    "fahrenheit",
  ),
];

function surfaceIndex(): ReadonlyMap<string, { definition: UnitDefinition; surface: UnitSurface }> {
  const index = new Map<string, { definition: UnitDefinition; surface: UnitSurface }>();
  UNIT_DEFINITIONS.forEach((definition) => {
    const symbolLower = definition.symbols.map((symbol) => symbol.toLowerCase());
    definition.surfaces.forEach((surface) => {
      const lower = surface.toLowerCase();
      if (index.has(lower)) {
        throw new Error(`Duplicate unit surface "${surface}" in the unit lexicon`);
      }
      index.set(lower, {
        definition,
        surface: {
          surface,
          lower,
          isSymbol: symbolLower.includes(lower),
          spellingForm: spellingForm(lower),
        },
      });
    });
  });
  return index;
}

export const UNIT_SURFACES = surfaceIndex();

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const UNIT_ALTERNATIVES = [...UNIT_SURFACES.values()]
  .map(({ surface }) => surface.surface)
  .sort((left, right) => right.length - left.length)
  .map(escapeRegExp)
  .join("|");

/** A number, optional gap and known unit; compound/multiplied forms are skipped. */
const UNIT_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}_])(\\d+(?:[.,]\\d+)?)([ \\t\\u00a0\\u202f]*)(${UNIT_ALTERNATIVES})(?![\\p{L}\\p{N}_/\\u00b7\\u00b2\\u00b3])`,
  "giu",
);

/** The number, gap and unit parts of one measurement span. */
export const MEASUREMENT_SPAN = /^(\d+(?:[.,]\d+)?)([ \t\u00a0\u202f]*)(.+)$/u;

const CURRENCY_PREFIX = new RegExp(
  `(?:[${CURRENCY_SYMBOL_CHARS}]|(?<![\\p{L}\\p{N}])(?:${CURRENCY_CODES}))[ \\t\\u00a0\\u202f]*$`,
  "u",
);

const LENGTH_BEFORE =
  /(?<![\p{L}\p{N}])(?:length|width|height|depth|radius|diameter|distance|span|elevation|thickness|clearance|offset|setback|wall|beam|pipe|slab|column|screen|fence|path|route)[ \t\u00a0\u202f]*$/iu;
const LENGTH_AFTER =
  /^[ \t\u00a0\u202f]*(?:long|wide|high|tall|deep|thick|apart|away|across|length|width|height|depth|radius|diameter|span|wall|beam|pipe|slab|column|screen|fence|path|route)(?![\p{L}])/iu;
const DIMENSION_BEFORE = /(?:\d[ \t\u00a0\u202f]*[x×][ \t\u00a0\u202f]*)$/u;
const DIMENSION_AFTER = /^[ \t\u00a0\u202f]*[x×][ \t\u00a0\u202f]*\d/u;

function isCurrencyPrefixed(text: string, numberStart: number): boolean {
  return CURRENCY_PREFIX.test(text.slice(Math.max(0, numberStart - 32), numberStart));
}

function hasClearLengthContext(text: string, start: number, end: number): boolean {
  const before = text.slice(Math.max(0, start - 32), start);
  const after = text.slice(end, Math.min(text.length, end + 32));
  return (
    LENGTH_BEFORE.test(before) ||
    LENGTH_AFTER.test(after) ||
    DIMENSION_BEFORE.test(before) ||
    DIMENSION_AFTER.test(after)
  );
}

export function casePattern(surface: string): "lower" | "upper" | "mixed" {
  if (surface === surface.toLowerCase()) return "lower";
  if (surface === surface.toUpperCase()) return "upper";
  return "mixed";
}

export function matchSourceCase(source: string, replacement: string): string {
  if (source === source.toUpperCase() && /[A-Z]/u.test(source)) return replacement.toUpperCase();
  if (/^\p{Lu}/u.test(source)) {
    return `${replacement.charAt(0).toUpperCase()}${replacement.slice(1)}`;
  }
  return replacement.toLowerCase();
}

export function isPluralSurface(surface: string): boolean {
  const lower = surface.toLowerCase();
  return lower !== "celsius" && lower.length > 3 && lower.endsWith("s");
}

function isLabel(
  text: string,
  start: number,
  end: number,
  number: string,
  gap: string,
  unit: string,
): boolean {
  if (gap === "" && /^(?:19|20)\d{2}$/u.test(number)) return true;
  if (text.charAt(end) === ")" && !text.slice(Math.max(0, start - 60), start).includes("(")) {
    return true;
  }
  const before = text.slice(Math.max(0, start - 16), start);
  return (
    /^[GMT]$/u.test(unit) ||
    (/(?:section|clause|paragraph|para|regulation|article|part|schedule|figure|table|appendix|item|note|and|or)\.?\s$/iu.test(
      before,
    ) &&
      gap === "")
  );
}

export const UNIT_SCANNER: VariantScanner = {
  family: "units",
  scan(text, emit) {
    [...text.matchAll(UNIT_PATTERN)].forEach((match) => {
      const index = match.index;
      if (index === undefined) return;
      const number = match[1] ?? "";
      const gap = match[2] ?? "";
      const unitText = match[3] ?? "";
      const found = UNIT_SURFACES.get(unitText.toLowerCase());
      if (found === undefined) return;
      const { definition, surface } = found;
      const unitStart = index + number.length + gap.length;
      const unitEnd = unitStart + unitText.length;
      const baseEnd = index + match[0].length;
      // "'000 tonnes" heads a column.
      if (isCurrencyPrefixed(text, index) || number === "000") return;
      // "Section 11G", "(HSE, 2023g)" and "…under the age of 18 g) Visitors" are labels.
      if (unitText.length === 1 && isLabel(text, index, baseEnd, number, gap, unitText)) return;
      /*
       * ponytail: unspaced bare `m` also means months or millions (`6m float`,
       * `£5m`). Without an adjacent length word or dimension it stays out of
       * the metre family rather than being guessed at; upgrade with a context
       * model only if unspaced metres in prose need reporting.
       */
      if (
        gap.length === 0 &&
        surface.isSymbol &&
        definition.unitKey === "metre" &&
        !hasClearLengthContext(text, index, baseEnd)
      ) {
        return;
      }
      emit(`units:${definition.unitKey}`, surface.isSymbol ? "symbol" : "named", index, baseEnd);
      emit(
        `units:${definition.unitKey}:spacing`,
        gap.length > 0 ? "spaced" : "unspaced",
        index,
        baseEnd,
      );
      if (surface.isSymbol) {
        emit(`units:${definition.unitKey}:case`, casePattern(unitText), index, baseEnd);
      } else {
        emit(`units:${definition.unitKey}:spelling`, surface.spellingForm, unitStart, unitEnd);
      }
      emit("units:system", definition.system, index, baseEnd);
    });
  },
};
