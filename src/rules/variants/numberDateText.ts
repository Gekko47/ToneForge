/**
 * Numbers-family scanner patterns and shared sealed scanner (Batch 21; split at Batch 22).
 *
 * The closed recognisers live in `numberDateLexicon.ts`; this file keeps the
 * module-scope patterns and the single scanner over them. Re-exported helpers
 * keep the original import surface stable.
 */
import { scanCounts } from "./countForms";
import type { VariantScanner } from "./types";
import {
  ORDINAL_PAIRS,
  parseDateText,
  parseNumberText,
  type ParsedNumber,
} from "./numberDateLexicon";
export {
  formatClockText,
  formatDateText,
  formatMeridiem,
  groupDigits,
  ordinalNumericFor,
  ordinalWordFor,
  parseDateText,
  parseNumberText,
  parseTimeText,
} from "./numberDateLexicon";
export type { DecimalForm, ThousandsForm } from "./numberDateLexicon";

export interface ClaimedSpan {
  readonly start: number;
  readonly end: number;
}

const DATE_CANDIDATE =
  /(?<![\p{L}\p{N}])(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[ \t]+[A-Za-z]{3,9}\.?,?[ \t]+\d{4}|[A-Za-z]{3,9}\.?[ \t]+\d{1,2},?[ \t]+\d{4}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})(?![\p{L}\p{N}])/gu;

const TWELVE_HOUR =
  /(?<![\p{L}\p{N}:])(1[0-2]|0?[1-9])(?::([0-5]\d))?[ \t\u00a0\u202f]*((?:[ap]\.m\.?|[ap]m))(?![\p{L}\p{N}])/giu;

const TWENTY_FOUR_HOUR =
  /(?<![\p{L}\p{N}:])([01]?\d|2[0-3]):([0-5]\d)(?![ \t\u00a0\u202f]*(?:[ap]\.m\.?|[ap]m))(?![\p{L}\p{N}])/giu;

const NUMBER_PATTERN =
  /(?<![\p{L}\p{N}_-])(\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)*)(?![\p{L}\p{N}_])(?!-\p{L})/gu;

import { isIdentifierRangeContext } from "../../shared/utils/rangeContext";

const RANGE_PATTERN =
  /(?<![\p{L}\p{N}_-])(\d+(?:[.,]\d+)?)(?:[ \t\u00a0\u202f]*(–|-)[ \t\u00a0\u202f]*|[ \t\u00a0\u202f]+to[ \t\u00a0\u202f]+)(\d+(?:[.,]\d+)?)(?![\p{L}\p{N}_])/gu;

const PERCENT_PATTERN =
  /(?<![\p{L}\p{N}_])(\d+(?:[.,]\d+)?)([ \t\u00a0\u202f]*)(%|percent|per[ \t\u00a0\u202f]+cent)(?![\p{L}\p{N}_])/giu;

export const CURRENCY_SYMBOL_CHARS = "$£€¥₹₩";
export const CURRENCY_CODES =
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

const SCALED = /^[ \u00a0]?(?:thousand|million|billion|bn|mn|[km%])(?![\p{L}\p{N}])/iu;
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
  return value >= 1800 && value <= 2100;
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
      // "£1.845 million" is a decimal, not one thousand eight hundred and forty-five.
      if (parsed.thousands === "dot" && SCALED.test(text.slice(end, end + 12))) return;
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
      if (isIdentifierRangeContext(text, start, end)) return;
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
    scanCounts(text, emit);
  },
};
