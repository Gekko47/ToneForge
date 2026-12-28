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
  ordinalWordFor,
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
  /(?<![\p{L}\p{N}]|\d[-/.])(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[ \t]+[A-Za-z]{3,9}\.?,?[ \t]+\d{4}|[A-Za-z]{3,9}\.?[ \t]+\d{1,2},?[ \t]+\d{4}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})(?![\p{L}\p{N}]|[-/.]\d)/gu;
const TWELVE_HOUR =
  /(?<![\p{L}\p{N}:])(1[0-2]|0?[1-9])(?::([0-5]\d))?[ \t\u00a0\u202f]*((?:[ap]\.m\.?|[ap]m))(?![\p{L}\p{N}])/giu;

const TWENTY_FOUR_HOUR =
  /(?<![\p{L}\p{N}:])([01]?\d|2[0-3]):([0-5]\d)(?![ \t\u00a0\u202f]*(?:[ap]\.m\.?|[ap]m))(?![\p{L}\p{N}])/giu;

const NUMBER_PATTERN =
  /(?<![\p{L}\p{N}_+-])(\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)*)(?![\p{L}\p{N}_])(?!-\p{L})/gu;

import { isSpaceGrouped, mayBeDate } from "../../shared/utils/marks";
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
      `(?<![\\p{L}\\p{N}_])(${CURRENCY_NUMBER})[ \\t\\u00a0\\u202f]+(?:dollars?|euros?|yen|rupees?|francs?|yuan)\\b`,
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
  return matchHits(text, DATE_CANDIDATE, (found) =>
    mayBeDate(text, found.index ?? 0, (found.index ?? 0) + found[0].length)
      ? (parseDateText(found[0])?.shape ?? null)
      : null,
  );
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

const ORDINAL_BEFORE = /(?<!\p{L})(?:the|a|this|that|its|their|his|her|our|my)\s$/iu;
const MONTH_AFTER =
  /^\s(?:of\s)?(?:January|February|March|April|May|June|July|August|September|October|November|December|century)/iu;

/** "the first" beside "the 1st": "first" alone is often an adverb, and "25th" has no short word. */
function isPlainOrdinal(text: string, hit: FormHit): boolean {
  if (!ORDINAL_BEFORE.test(text.slice(Math.max(0, hit.start - 8), hit.start))) return false;
  if (MONTH_AFTER.test(text.slice(hit.end, hit.end + 14))) return false;
  return hit.formId === "word-ordinal" || ordinalWordFor(text.slice(hit.start, hit.end)) !== null;
}

/** A sentence leads into an amount: "cost 25000", "£25000". */
const AMOUNT_BEFORE = /(?:[$£€¥₹₩]\s?|(?<!\p{L})\p{Ll}+[,:]?\s)$/u;
const NUMBERED_THING =
  /(?<!\p{L})(?:no|nos|number|ref|reference|order|invoice|id|code|page|case|job|room|unit|account|item|file|drawing)\.?\s$/iu;

/**
 * Whether a number shows how thousands are grouped.
 *
 * "1000" beside "10,800" is a common convention, a long number with no gap is often a
 * reference, and two table cells read together look like "600 900".
 */
function showsGrouping(text: string, start: number, end: number, parsed: ParsedNumber): boolean {
  const before = text.slice(Math.max(0, start - 14), start);
  const after = text.slice(end, end + 12);
  if (parsed.thousands === "none") {
    if (NUMBERED_THING.test(before)) return false;
    // "612469 Harbour Limited" is a company.
    if (
      /^(?:\s\p{Lu}[\p{L}&]*){1,4}\s(?:Limited|Ltd|Inc|Corp|LLC)/u.test(text.slice(end, end + 60))
    )
      return false;
    return AMOUNT_BEFORE.test(before) || (before === "" ? /^\s\p{Ll}/u.test(after) : false);
  }
  return parsed.thousands !== "space" || isSpaceGrouped(text, start, end);
}

function isYearLike(parsed: ParsedNumber): boolean {
  if (parsed.thousands !== "none" || parsed.decimal !== "none") return false;
  if (parsed.integerDigits.length !== 4) return false;
  const value = Number(parsed.integerDigits);
  return value >= 1800 && value <= 2100;
}

function scanText(text: string, emit: Parameters<VariantScanner["scan"]>[1]): void {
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
    // "8.475" and "£1.845 million" are decimals; only "1.845.000" is grouped with dots.
    if (parsed.thousands === "dot" && parsed.integerDigits.length < 7) return;
    // "2013.77" and "2011,130" are a year and its note.
    if (/^(?:19|20)\d{2}[.,]\d{1,3}$/u.test(found[0])) return;
    // "20062009" is two years, and "1560,1566" two pages.
    if (/^(?:(?:19|20)\d{2}){2}$|^\d{4},\d{4}$/u.test(found[0])) return;
    if (showsGrouping(text, start, end, parsed)) {
      emit("numbers:separator-thousands", parsed.thousands, start, end);
    }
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
    // "from 26 to 28" is the wording of a sentence, not another mark for a range.
    if (dash === undefined || Number(found[1]) >= Number(found[3])) return;
    const formId = dash === "\u2013" ? "en-dash" : "hyphen";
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
  currencyHits(text).forEach((hit) => {
    // "in real 2011 dollars" is a price basis, not a sum.
    if (hit.formId === "spelled" && /^(?:19|20)\d{2}\s/u.test(text.slice(hit.start, hit.end))) {
      return;
    }
    emit("numbers:currency", hit.formId, hit.start, hit.end);
  });
  ordinalHits(text)
    .filter((hit) => isPlainOrdinal(text, hit))
    .forEach((hit) => emit("numbers:ordinal", hit.formId, hit.start, hit.end));
  scanCounts(text, emit);
}

interface TextHit {
  readonly nodeIndex: number;
  readonly groupKey: string;
  readonly formId: string;
  readonly start: number;
  readonly end: number;
}

const THOUSANDS = "numbers:separator-thousands";
const isFourDigits = (written: string): boolean =>
  /^\d{4}(?:\.\d+)?$/u.test(written.replace(/[,\s\u00a0\u202f]/gu, ""));

/**
 * Two questions only the whole report can answer: "1000" beside "10,800" is a common
 * convention but beside "1,500" is not, and "04/11/2023" beside "29/10/2023" is day first.
 */
function settle(hits: readonly TextHit[], textOf: (hit: TextHit) => string): readonly TextHit[] {
  const groupsFour = hits.some(
    (hit) => hit.groupKey === THOUSANDS && hit.formId !== "none" && isFourDigits(textOf(hit)),
  );
  const orders = new Set(
    hits
      .filter((hit) => hit.formId === "day-first" || hit.formId === "month-first")
      .map((hit) => hit.formId),
  );
  const [order] = orders;
  return hits.flatMap((hit) => {
    if (hit.groupKey === THOUSANDS && hit.formId === "none") {
      return groupsFour || !isFourDigits(textOf(hit)) ? [hit] : [];
    }
    if (hit.formId !== "numeric-ambiguous" || orders.size !== 1 || order === undefined)
      return [hit];
    return [{ ...hit, formId: order }];
  });
}

/** The registered numbers-family scanner (dates, times, separators, ranges and forms). */
export const NUMBER_DATE_SCANNER: VariantScanner = {
  family: "numbers",
  scan(text, emit) {
    const hits: TextHit[] = [];
    scanText(text, (groupKey, formId, start, end) =>
      hits.push({ nodeIndex: 0, groupKey, formId, start, end }),
    );
    settle(hits, (hit) => text.slice(hit.start, hit.end)).forEach((hit) =>
      emit(hit.groupKey, hit.formId, hit.start, hit.end),
    );
  },
  scanDocument({ examinedNodes }, emit) {
    const hits: TextHit[] = [];
    examinedNodes.forEach((node, nodeIndex) =>
      scanText(node.text ?? "", (groupKey, formId, start, end) =>
        hits.push({ nodeIndex, groupKey, formId, start, end }),
      ),
    );
    const textOf = (hit: TextHit): string =>
      (examinedNodes[hit.nodeIndex]?.text ?? "").slice(hit.start, hit.end);
    settle(hits, textOf).forEach((hit) =>
      emit(hit.nodeIndex, hit.groupKey, hit.formId, hit.start, hit.end),
    );
  },
};
