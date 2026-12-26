/** The choices offered for how numbers and amounts are written. */
import type { CurrencyProfile, NumberProfile } from "../../core/domain/StyleProfile";

export const PERCENTAGE_SPACING_OPTIONS: readonly (readonly [
  NumberProfile["percentageSpacing"],
  string,
])[] = [
  ["space", "Space — 50 %"],
  ["tight", "Tight — 50%"],
];
export const NEGATIVE_NUMBER_OPTIONS: readonly (readonly [
  NumberProfile["negativeNumber"],
  string,
])[] = [
  ["minus", "Minus sign — -5"],
  ["parenthesis", "Parentheses — (5)"],
  ["asWritten", "As written — not checked"],
];
export const RANGE_STYLE_OPTIONS: readonly (readonly [NumberProfile["rangeStyle"], string])[] = [
  ["enDash", "En dash — 5–10"],
  ["hyphen", "Hyphen — 5-10"],
  ["to", "The word to — 5 to 10"],
  ["asWritten", "As written — not checked"],
];
export const CURRENCY_REPRESENTATION_OPTIONS: readonly (readonly [
  CurrencyProfile["representation"],
  string,
])[] = [
  ["symbol", "Symbol — £100"],
  ["code", "Code — GBP 100"],
];
export const CURRENCY_SPACING_OPTIONS: readonly (readonly [
  CurrencyProfile["symbolSpacing"],
  string,
])[] = [
  ["space", "Space — £ 100"],
  ["tight", "Tight — £100"],
];
export const CURRENCY_MAGNITUDE_OPTIONS: readonly (readonly [
  CurrencyProfile["magnitude"],
  string,
])[] = [
  ["full", "In full — 4,200,000"],
  ["thousands", "Abbreviated — 4.2k"],
  ["millions", "Abbreviated — 4.2m"],
  ["asWritten", "As written — not checked"],
];
