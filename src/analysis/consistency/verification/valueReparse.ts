/**
 * G2 (Batch 48): read the values in the two quotes again. It can only demote:
 * when both quotes state one comparable value and those values agree, the
 * claimed conflict is not borne out. No comparable value changes nothing.
 */
import { compatibleUnits, toBaseUnit } from "../normalisation/quantities";
import type { ConsistencyCheckId } from "../contracts";

/** Only the checks that compare stated values. */
const VALUE_CHECKS: readonly ConsistencyCheckId[] = ["C2", "C3", "C4", "C6", "C9"];

export interface Quoted {
  /** The exact stretch of the quote that states the value. */
  readonly raw: string;
  readonly kind: "date" | "number";
  readonly value: number;
  /** Unit or currency word, lowercased; empty when bare. */
  readonly unit: string;
  readonly decimals: number;
  /** The multiplier word applied to the stated figure; 1 when there is none. */
  readonly scale?: number;
  readonly approximate: boolean;
}

const MONTHS =
  "january february march april may june july august september october november december".split(
    " ",
  );
const ISO_DATE = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const LONG_DATE = new RegExp(`\\b(\\d{1,2}) (${MONTHS.join("|")}) (\\d{4})\\b`, "gi");
/** A sign, a currency symbol, the figure and the word or suffix after it. */
const NUMBER =
  /(?:(?<![\w.%])([-−]))?(?:([£$€])\s?([-−])?)?(\d[\d,]*(?:\.\d+)?)(-(?=(?:thousand|million|billion|trillion)\b)|\s?)(%|[a-z]{1,12}\b)?/gi;
const APPROXIMATE = /\b(about|approximately|approx\.?|around|roughly|some|circa)\s*[£$€]?$/i;
const MULTIPLIERS: Readonly<Record<string, number>> = {
  thousand: 1e3,
  million: 1e6,
  billion: 1e9,
  trillion: 1e12,
};
/** Short forms read as multipliers after a currency symbol only: "m" is also metres. */
const MONEY_SUFFIXES: Readonly<Record<string, number>> = {
  k: 1e3,
  m: 1e6,
  mn: 1e6,
  b: 1e9,
  bn: 1e9,
  tn: 1e12,
};
/** Words that follow a number without being its unit. */
const NOT_UNITS = new Set(["and", "or", "of", "in", "on", "the", "to", "for", "by", "was", "is"]);

function dates(text: string): Quoted[] {
  const found = (raw: string, year: number, month: number, day: number): Quoted => ({
    raw,
    kind: "date",
    value: Date.UTC(year, month, day),
    unit: "",
    decimals: 0,
    approximate: false,
  });
  return [
    ...[...text.matchAll(ISO_DATE)].map((m) =>
      found(m[0], Number(m[1]), Number(m[2]) - 1, Number(m[3])),
    ),
    ...[...text.matchAll(LONG_DATE)].map((m) =>
      found(m[0], Number(m[3]), MONTHS.indexOf((m[2] ?? "").toLowerCase()), Number(m[1])),
    ),
  ];
}

/** Every value a quote states: dates, else numbers with their adjacent unit. */
export function quotedValues(text: string): Quoted[] {
  const dated = dates(text);
  if (dated.length > 0) return dated;
  return [...text.matchAll(NUMBER)].map(quotedNumber(text));
}

function quotedNumber(text: string): (match: RegExpMatchArray) => Quoted {
  return (match) => {
    const [whole, outerSign, currency, innerSign, figure = "", gap, suffix] = match;
    const digits = figure.replace(/,/g, "");
    const word = (suffix ?? "").toLowerCase();
    const scale = MULTIPLIERS[word] ?? (currency === undefined ? undefined : MONEY_SUFFIXES[word]);
    const sign = outerSign === undefined && innerSign === undefined ? 1 : -1;
    // An ordinary word after a money figure is prose, not part of the value.
    const prose = currency !== undefined && scale === undefined && gap !== "";
    const trailing = NOT_UNITS.has(word) || (prose && word !== "");
    const stated = whole.trim();
    let unit = NOT_UNITS.has(word) || scale !== undefined ? "" : word;
    // Letters stuck to a money figure that are not understood stay in the unit,
    // so the figure never agrees or aligns with a plain amount.
    if (currency !== undefined) unit = scale === undefined && !prose ? currency + word : currency;
    return {
      raw: trailing ? stated.slice(0, -word.length).trim() : stated,
      kind: "number" as const,
      value: sign * Number(digits) * (scale ?? 1),
      unit,
      decimals: digits.split(".")[1]?.length ?? 0,
      scale: scale ?? 1,
      approximate: APPROXIMATE.test(text.slice(0, match.index).trimEnd()),
    };
  };
}

function singular(unit: string): string {
  return unit.length > 2 && unit.endsWith("s") ? unit.slice(0, -1) : unit;
}

/** Whether two values are the same, across units and a stated "about". */
export function valuesAgree(left: Quoted, right: Quoted): boolean {
  if (left.kind !== right.kind) return false;
  let other = right.value;
  if (singular(left.unit) !== singular(right.unit)) {
    if (!compatibleUnits(left.unit, right.unit)) return false;
    const base = toBaseUnit(right.value, right.unit);
    const scale = toBaseUnit(1, left.unit);
    if (base === null || scale === null || scale === 0) return false;
    other = base / scale;
  }
  if (Math.abs(left.value - other) <= Math.abs(left.value) * 1e-9) return true;
  if (!left.approximate && !right.approximate) return false;
  const rough = left.approximate ? left : right;
  // The size of the last figure the rough statement commits to.
  const zeros = /0*$/.exec(String(Math.trunc(rough.value)))?.[0].length ?? 0;
  const step = rough.decimals > 0 ? (rough.scale ?? 1) / 10 ** rough.decimals : 10 ** zeros;
  const rounded = (value: number): number => Math.round(value / step);
  return rounded(left.value) === rounded(other);
}

/** True when the quotes' own values agree, so the conflict is not borne out. */
export function valuesAgreeOnReparse(
  checkId: ConsistencyCheckId,
  left: string,
  right: string,
): boolean {
  if (!VALUE_CHECKS.includes(checkId)) return false;
  const [a, ...moreA] = quotedValues(left);
  const [b, ...moreB] = quotedValues(right);
  if (a === undefined || b === undefined || moreA.length > 0 || moreB.length > 0) return false;
  return valuesAgree(a, b);
}
