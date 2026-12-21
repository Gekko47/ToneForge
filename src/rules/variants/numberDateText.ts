/**
 * Closed recognisers and text helpers for the numbers variant family (Batch 21).
 *
 * `language.ts` keeps its date, time and currency vocabularies private and
 * `src/rules/variants/**` may not import the sibling rule module, so this file
 * owns the local closed recognisers. Date shapes mirror `describeDateShape`;
 * currency codes/symbols mirror the existing rule's sets; the ordinal word list
 * is the closed paired lexicon. Role-dependent numerals-versus-words are not
 * recognised here by design.
 */
import type { VariantScanner } from "./types";

export interface ClaimedSpan {
  readonly start: number;
  readonly end: number;
}

export type ThousandsForm = "none" | "comma" | "dot" | "space";
export type DecimalForm = "comma" | "dot";

export interface ParsedNumber {
  readonly integerDigits: string;
  readonly fractionDigits: string;
  readonly thousands: ThousandsForm;
  readonly decimal: "none" | DecimalForm;
}

const SPACE_GROUPING = /^\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?$/u;
const COMMA_GROUPING = /^\d{1,3}(?:,\d{3})+$/u;
const DOT_GROUPING = /^\d{1,3}(?:\.\d{3})+$/u;
const FRACTION_ONLY = /^(\d+)(?:([.,])(\d+))?$/u;

function parseDecimalOnly(raw: string, thousands: ThousandsForm): ParsedNumber | null {
  const match = FRACTION_ONLY.exec(raw);
  if (match === null) return null;
  return {
    integerDigits: match[1] ?? "",
    fractionDigits: match[3] ?? "",
    thousands,
    decimal: match[2] === "," ? "comma" : match[2] === "." ? "dot" : "none",
  };
}

/** Read a number's integer digits, grouping style and decimal separator. */
export function parseNumberText(raw: string): ParsedNumber | null {
  if (/[ \u00a0\u202f]/u.test(raw)) {
    if (!SPACE_GROUPING.test(raw)) return null;
    return parseDecimalOnly(raw.replace(/[ \u00a0\u202f]/gu, ""), "space");
  }
  const separators = [...raw.matchAll(/[.,]/gu)];
  const last = separators[separators.length - 1];
  if (last === undefined) {
    return { integerDigits: raw, fractionDigits: "", thousands: "none", decimal: "none" };
  }
  const lastChar = last[0];
  const lastIndex = last.index;
  if (lastIndex === undefined) return null;
  const leading = raw.slice(0, lastIndex);
  const trailing = raw.slice(lastIndex + 1);
  const chars = new Set(separators.map((match) => match[0]));
  if (chars.size === 2) {
    const groupingChar = lastChar === "." ? "," : ".";
    const groupingPattern = groupingChar === "," ? COMMA_GROUPING : DOT_GROUPING;
    if (!groupingPattern.test(leading)) return null;
    return {
      integerDigits: leading.split(groupingChar).join(""),
      fractionDigits: trailing,
      thousands: groupingChar === "," ? "comma" : "dot",
      decimal: lastChar === "," ? "comma" : "dot",
    };
  }
  const groupingPattern = lastChar === "," ? COMMA_GROUPING : DOT_GROUPING;
  if (groupingPattern.test(raw)) {
    return {
      integerDigits: raw.split(lastChar).join(""),
      fractionDigits: "",
      thousands: lastChar === "," ? "comma" : "dot",
      decimal: "none",
    };
  }
  if (leading.includes(lastChar)) {
    if (!groupingPattern.test(leading)) return null;
    return {
      integerDigits: leading.split(lastChar).join(""),
      fractionDigits: trailing,
      thousands: lastChar === "," ? "comma" : "dot",
      decimal: lastChar === "," ? "comma" : "dot",
    };
  }
  if (!/^\d+$/u.test(leading) || trailing.length === 0) return null;
  return {
    integerDigits: leading,
    fractionDigits: trailing,
    thousands: "none",
    decimal: lastChar === "," ? "comma" : "dot",
  };
}

/** Insert a grouping separator every three digits from the right. */
export function groupDigits(digits: string, separator: string): string {
  if (separator.length === 0) return digits;
  return digits.replace(/\B(?=(\d{3})+(?!\d))/gu, separator);
}

export type DateShape =
  "iso" | "day-first" | "month-first" | "text-day-first" | "text-month-first" | "numeric-ambiguous";

export interface ParsedDate {
  readonly shape: DateShape;
  readonly day: number | null;
  readonly month: number | null;
  readonly year: string;
  readonly separator: string;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const MONTH_INDEX: ReadonlyMap<string, number> = (() => {
  const index = new Map<string, number>();
  MONTH_NAMES.forEach((name, position) => {
    index.set(name.toLowerCase(), position + 1);
    index.set(name.slice(0, 3).toLowerCase(), position + 1);
  });
  index.set("sept", 9);
  return index;
})();

function monthNumber(name: string): number | null {
  return MONTH_INDEX.get(name.toLowerCase()) ?? null;
}

export function monthFullName(month: number): string | undefined {
  return MONTH_NAMES[month - 1];
}

/** Parse one date text into the closed shape vocabulary, or `null`. */
export function parseDateText(text: string): ParsedDate | null {
  const iso = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/u.exec(text);
  if (iso !== null) {
    const month = Number(iso[3]);
    const day = Number(iso[4]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return { shape: "iso", day, month, year: iso[1] ?? "", separator: iso[2] ?? "-" };
  }
  const dayFirst = /^(\d{1,2})[ \t]+([A-Za-z]{3,9})\.?,?[ \t]+(\d{4})$/u.exec(text);
  if (dayFirst !== null) {
    const day = Number(dayFirst[1]);
    const month = monthNumber(dayFirst[2] ?? "");
    if (month === null || day < 1 || day > 31) return null;
    return { shape: "text-day-first", day, month, year: dayFirst[3] ?? "", separator: "/" };
  }
  const monthFirst = /^([A-Za-z]{3,9})\.?[ \t]+(\d{1,2}),?[ \t]+(\d{4})$/u.exec(text);
  if (monthFirst !== null) {
    const month = monthNumber(monthFirst[1] ?? "");
    const day = Number(monthFirst[2]);
    if (month === null || day < 1 || day > 31) return null;
    return { shape: "text-month-first", day, month, year: monthFirst[3] ?? "", separator: "/" };
  }
  const numeric = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{2,4})$/u.exec(text);
  if (numeric === null) return null;
  const first = Number(numeric[1]);
  const second = Number(numeric[3]);
  if (first < 1 || first > 31 || second < 1 || second > 31) return null;
  const year = numeric[4] ?? "";
  const separator = numeric[2] ?? "/";
  if (first > 12 && second <= 12) {
    return { shape: "day-first", day: first, month: second, year, separator };
  }
  if (second > 12 && first <= 12) {
    return { shape: "month-first", day: second, month: first, year, separator };
  }
  if (first <= 12 && second <= 12) {
    return { shape: "numeric-ambiguous", day: null, month: null, year, separator };
  }
  return null;
}

/** Render an unambiguous date into one target shape; `null` when impossible. */
export function formatDateText(parsed: ParsedDate, targetFormId: string): string | null {
  if (parsed.day === null || parsed.month === null) return null;
  const dd = String(parsed.day).padStart(2, "0");
  const mm = String(parsed.month).padStart(2, "0");
  const separator = parsed.separator;
  switch (targetFormId) {
    case "iso":
      return `${parsed.year}${separator}${mm}${separator}${dd}`;
    case "day-first":
      return `${dd}${separator}${mm}${separator}${parsed.year}`;
    case "month-first":
      return `${mm}${separator}${dd}${separator}${parsed.year}`;
    case "text-day-first":
      return `${parsed.day} ${monthFullName(parsed.month) ?? ""} ${parsed.year}`;
    case "text-month-first":
      return `${monthFullName(parsed.month) ?? ""} ${parsed.day}, ${parsed.year}`;
    default:
      return null;
  }
}

export interface ParsedTime {
  readonly hour: number;
  readonly minutes: string | null;
  readonly meridiem: string | null;
  readonly clock: "12h" | "24h";
}

const TIME_12H_TEXT = /^(\d{1,2})(?::(\d{2}))?[ \t\u00a0\u202f]*((?:[ap]\.m\.?|[ap]m))$/iu;
const TIME_24H_TEXT = /^(\d{1,2}):(\d{2})$/u;

/** Parse one 12-hour or 24-hour time text, or `null`. */
export function parseTimeText(text: string): ParsedTime | null {
  const twelve = TIME_12H_TEXT.exec(text);
  if (twelve !== null) {
    const hour = Number(twelve[1]);
    const minutes = twelve[2] ?? null;
    if (hour < 1 || hour > 12) return null;
    if (minutes !== null && Number(minutes) > 59) return null;
    return { hour, minutes, meridiem: twelve[3] ?? null, clock: "12h" };
  }
  const twentyFour = TIME_24H_TEXT.exec(text);
  if (twentyFour === null) return null;
  const hour = Number(twentyFour[1]);
  const minutes = twentyFour[2] ?? "00";
  if (hour > 23 || Number(minutes) > 59) return null;
  return { hour, minutes, meridiem: null, clock: "24h" };
}

function hour24Of(parsed: ParsedTime): number {
  if (parsed.clock === "24h") return parsed.hour;
  const isPm = parsed.meridiem?.toLowerCase().startsWith("p") ?? false;
  return (parsed.hour % 12) + (isPm ? 12 : 0);
}

/** Render one time in the target clock convention; `null` when impossible. */
export function formatClockText(parsed: ParsedTime, targetFormId: string): string | null {
  const minutes = parsed.minutes ?? "00";
  if (targetFormId === "24h") {
    return `${String(hour24Of(parsed)).padStart(2, "0")}:${minutes}`;
  }
  if (targetFormId === "12h") {
    const hour24 = hour24Of(parsed);
    const suffix = hour24 < 12 ? "am" : "pm";
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return `${hour12}:${minutes} ${suffix}`;
  }
  return null;
}

/** Render one am/pm marker in the target presentation form. */
export function formatMeridiem(raw: string, targetFormId: string): string | null {
  const letter = raw.charAt(0).toLowerCase();
  if (letter !== "a" && letter !== "p") return null;
  const upper = letter.toUpperCase();
  switch (targetFormId) {
    case "plain":
      return `${letter}m`;
    case "upper":
      return `${upper}M`;
    case "dotted":
      return `${letter}.m.`;
    case "dotted-upper":
      return `${upper}.M.`;
    default:
      return null;
  }
}

/** The closed written↔numeric ordinal lexicon. */
export const ORDINAL_PAIRS: readonly (readonly [string, string])[] = [
  ["first", "1st"],
  ["second", "2nd"],
  ["third", "3rd"],
  ["fourth", "4th"],
  ["fifth", "5th"],
  ["sixth", "6th"],
  ["seventh", "7th"],
  ["eighth", "8th"],
  ["ninth", "9th"],
  ["tenth", "10th"],
  ["eleventh", "11th"],
  ["twelfth", "12th"],
  ["twentieth", "20th"],
  ["hundredth", "100th"],
];

export function ordinalWordFor(numeric: string): string | null {
  const lower = numeric.toLowerCase();
  return ORDINAL_PAIRS.find(([, digits]) => digits === lower)?.[0] ?? null;
}

export function ordinalNumericFor(word: string): string | null {
  const lower = word.toLowerCase();
  return ORDINAL_PAIRS.find(([name]) => name === lower)?.[1] ?? null;
}

const DATE_CANDIDATE =
  /(?<![\p{L}\p{N}])(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[ \t]+[A-Za-z]{3,9}\.?,?[ \t]+\d{4}|[A-Za-z]{3,9}\.?[ \t]+\d{1,2},?[ \t]+\d{4}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})(?![\p{L}\p{N}])/gu;

const TWELVE_HOUR =
  /(?<![\p{L}\p{N}:])(1[0-2]|0?[1-9])(?::([0-5]\d))?[ \t\u00a0\u202f]*((?:[ap]\.m\.?|[ap]m))(?![\p{L}\p{N}])/giu;

const TWENTY_FOUR_HOUR =
  /(?<![\p{L}\p{N}:])([01]?\d|2[0-3]):([0-5]\d)(?![ \t\u00a0\u202f]*(?:[ap]\.m\.?|[ap]m))(?![\p{L}\p{N}])/giu;

const NUMBER_PATTERN =
  /(?<![\p{L}\p{N}_-])(\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)*)(?![\p{L}\p{N}_])(?!-\p{L})/gu;

const RANGE_PATTERN =
  /(?<![\p{L}\p{N}_-])(\d+(?:[.,]\d+)?)(?:[ \t\u00a0\u202f]*(–|-)[ \t\u00a0\u202f]*|[ \t\u00a0\u202f]+to[ \t\u00a0\u202f]+)(\d+(?:[.,]\d+)?)(?![\p{L}\p{N}_])/gu;

const PERCENT_PATTERN =
  /(?<![\p{L}\p{N}_])(\d+(?:[.,]\d+)?)([ \t\u00a0\u202f]*)(%|percent|per[ \t\u00a0\u202f]+cent)(?![\p{L}\p{N}_])/giu;

const CURRENCY_SYMBOL_CHARS = "$£€¥₹₩";
const CURRENCY_CODES =
  "USD|EUR|GBP|JPY|AUD|CAD|CHF|SEK|NOK|DKK|INR|CNY|BRL|ZAR|KRW|MXN|SGD|HKD|NZD|TRY|AED|SAR|PLN|THB|IDR|MYR|PHP|VND|CZK|HUF|ILS|CLP|COP|ARS|EGP|NGN|UAH|RON|BGN|ISK";
const CURRENCY_NUMBER = "\\d+(?:[.,]\\d+)*";
const CURRENCY_GAP = "[ \\t\\u00a0\\u202f]*";

const CURRENCY_PATTERNS: readonly {
  readonly pattern: RegExp;
  readonly formId: "currency-symbol" | "iso-code" | "spelled";
}[] = [
  {
    pattern: new RegExp(
      `(?<![\\p{L}\\p{N}_])([${CURRENCY_SYMBOL_CHARS}])${CURRENCY_GAP}(${CURRENCY_NUMBER})(?![\\p{L}\\p{N}_])`,
      "gu",
    ),
    formId: "currency-symbol",
  },
  {
    pattern: new RegExp(
      `(?<![\\p{L}\\p{N}_])(${CURRENCY_NUMBER})${CURRENCY_GAP}([${CURRENCY_SYMBOL_CHARS}])(?![\\p{L}\\p{N}_])`,
      "gu",
    ),
    formId: "currency-symbol",
  },
  {
    pattern: new RegExp(
      `(?<![\\p{L}\\p{N}])(?:${CURRENCY_CODES})\\b${CURRENCY_GAP}(${CURRENCY_NUMBER})(?![\\p{L}\\p{N}_])`,
      "gu",
    ),
    formId: "iso-code",
  },
  {
    pattern: new RegExp(
      `(?<![\\p{L}\\p{N}_])(${CURRENCY_NUMBER})${CURRENCY_GAP}(?:${CURRENCY_CODES})\\b`,
      "gu",
    ),
    formId: "iso-code",
  },
  {
    pattern: new RegExp(
      `(?<![\\p{L}\\p{N}_])(${CURRENCY_NUMBER})[ \\t\\u00a0\\u202f]+(?:dollars?|euros?|cents?|pence|yen|rupees?|francs?|yuan)\\b`,
      "giu",
    ),
    formId: "spelled",
  },
];

const NUMERIC_ORDINAL_PATTERN = /(?<![\p{L}\p{N}_])(\d+)(?:st|nd|rd|th)(?![\p{L}\p{N}_])/giu;
const ORDINAL_WORD_PATTERN = new RegExp(
  `\\b(?:${ORDINAL_PAIRS.map(([word]) => word)
    .sort((left, right) => right.length - left.length)
    .join("|")})\\b`,
  "giu",
);

interface FormHit {
  readonly formId: string;
  readonly start: number;
  readonly end: number;
}

interface TimeHit extends FormHit {
  readonly meridiemForm: string | null;
}

function matchHits(
  text: string,
  pattern: RegExp,
  formFor: (match: RegExpMatchArray) => string | null,
): FormHit[] {
  const hits: FormHit[] = [];
  [...text.matchAll(pattern)].forEach((found) => {
    const start = found.index;
    if (start === undefined) return;
    const formId = formFor(found);
    if (formId === null) return;
    hits.push({ formId, start, end: start + found[0].length });
  });
  return hits;
}

function dateHits(text: string): FormHit[] {
  return matchHits(text, DATE_CANDIDATE, (found) => parseDateText(found[0])?.shape ?? null);
}

function meridiemForm(raw: string): string {
  const dotted = raw.includes(".");
  const upper = raw === raw.toUpperCase();
  if (dotted && upper) return "dotted-upper";
  if (dotted) return "dotted";
  return upper ? "upper" : "plain";
}

function timeHits(text: string): TimeHit[] {
  const hits: TimeHit[] = [];
  [...text.matchAll(TWELVE_HOUR)].forEach((found) => {
    const start = found.index;
    if (start === undefined) return;
    hits.push({
      formId: "12h",
      start,
      end: start + found[0].length,
      meridiemForm: meridiemForm(found[3] ?? ""),
    });
  });
  [...text.matchAll(TWENTY_FOUR_HOUR)].forEach((found) => {
    const start = found.index;
    if (start === undefined) return;
    hits.push({ formId: "24h", start, end: start + found[0].length, meridiemForm: null });
  });
  return hits.sort((left, right) => left.start - right.start);
}

function currencyHits(text: string): FormHit[] {
  const hits: FormHit[] = [];
  CURRENCY_PATTERNS.forEach(({ pattern, formId }) => {
    [...text.matchAll(pattern)].forEach((found) => {
      const start = found.index;
      if (start === undefined) return;
      hits.push({ formId, start, end: start + found[0].length });
    });
  });
  const sorted = hits.sort(
    (left, right) => left.start - right.start || right.end - right.start - (left.end - left.start),
  );
  const accepted: FormHit[] = [];
  sorted.forEach((candidate) => {
    if (accepted.some((kept) => candidate.start < kept.end && kept.start < candidate.end)) return;
    accepted.push(candidate);
  });
  return accepted;
}

function ordinalHits(text: string): FormHit[] {
  return [
    ...matchHits(text, NUMERIC_ORDINAL_PATTERN, () => "numeric-ordinal"),
    ...matchHits(text, ORDINAL_WORD_PATTERN, () => "word-ordinal"),
  ].sort((left, right) => left.start - right.start);
}

function isYearLike(parsed: ParsedNumber): boolean {
  if (parsed.thousands !== "none" || parsed.decimal !== "none") return false;
  if (parsed.integerDigits.length !== 4) return false;
  const value = Number(parsed.integerDigits);
  return value >= 1000 && value <= 2999;
}

/** The registered numbers-family scanner (dates, times, separators, ranges and forms). */
export const NUMBER_DATE_SCANNER: VariantScanner = {
  family: "numbers",
  scan(text, emit) {
    const claimed: ClaimedSpan[] = [];
    const overlapsClaimed = (start: number, end: number) =>
      claimed.some((span) => start < span.end && span.start < end);

    dateHits(text).forEach((hit) => {
      emit("numbers:date", hit.formId, hit.start, hit.end);
      claimed.push({ start: hit.start, end: hit.end });
    });
    timeHits(text).forEach((hit) => {
      emit("numbers:time", hit.formId, hit.start, hit.end);
      if (hit.meridiemForm !== null) {
        emit("numbers:time-meridiem", hit.meridiemForm, hit.start, hit.end);
      }
      claimed.push({ start: hit.start, end: hit.end });
    });
    [...text.matchAll(NUMBER_PATTERN)].forEach((found) => {
      const start = found.index;
      if (start === undefined) return;
      const end = start + found[0].length;
      if (overlapsClaimed(start, end)) return;
      const parsed = parseNumberText(found[0]);
      if (parsed === null || parsed.integerDigits.length < 4 || isYearLike(parsed)) return;
      emit("numbers:separator-thousands", parsed.thousands, start, end);
      if (parsed.decimal !== "none") {
        emit("numbers:separator-decimal", parsed.decimal, start, end);
      }
    });
    [...text.matchAll(RANGE_PATTERN)].forEach((found) => {
      const start = found.index;
      if (start === undefined) return;
      const end = start + found[0].length;
      if (overlapsClaimed(start, end)) return;
      const dash = found[2];
      const formId = dash === "\u2013" ? "en-dash" : dash === "-" ? "hyphen" : "to";
      emit("numbers:range", formId, start, end);
    });
    [...text.matchAll(PERCENT_PATTERN)].forEach((found) => {
      const start = found.index;
      if (start === undefined) return;
      const gap = found[2] ?? "";
      const word = (found[3] ?? "").toLowerCase();
      const formId =
        word === "%" ? "percent-symbol" : word === "percent" ? "percent-word" : "percent-two-words";
      if (formId !== "percent-symbol" && gap.length === 0) return;
      const end = start + found[0].length;
      emit("numbers:percent", formId, start, end);
      if (formId === "percent-symbol") {
        emit("numbers:percent-spacing", gap.length > 0 ? "spaced" : "unspaced", start, end);
      }
    });
    currencyHits(text).forEach((hit) => emit("numbers:currency", hit.formId, hit.start, hit.end));
    ordinalHits(text).forEach((hit) => emit("numbers:ordinal", hit.formId, hit.start, hit.end));
  },
};
