/**
 * Typography scanner patterns and the single typography scanner (Batch 22).
 *
 * Keeps the module-scope patterns and group keys; the family rules and
 * adapter live in `typographyVariants.ts`.
 */
import type { VariantScanner } from "./types";
import { scanSerialComma } from "./serialComma";
export const DOUBLE_QUOTES = "typography:double-quotes";
export const APOSTROPHES = "typography:apostrophes";
export const OUTER_QUOTES = "typography:outer-quotes";
export const DASH_ROLE = "typography:dash-role";
export const EM_DASH_SPACING = "typography:em-dash-spacing";
export const ELLIPSIS = "typography:ellipsis";

export const STRAIGHT_DOUBLE = '"';
export const CURLY_DOUBLE_OPEN = "\u201c";
export const CURLY_DOUBLE_CLOSE = "\u201d";
export const STRAIGHT_APOSTROPHE = "'";
export const CURLY_APOSTROPHE = "\u2019";
export const EN_DASH = "\u2013";
export const EM_DASH = "\u2014";
export const ELLIPSIS_CHAR = "\u2026";

const DOUBLE_QUOTE_PATTERN = /["\u201c\u201d]/gu;
const APOSTROPHE_PATTERN = /(?<=[\p{L}])['\u2019](?=[\p{L}])/gu;
const OUTER_QUOTE_PATTERN = /["\u201c'\u2018]/gu;
/** A longer run of dots leads the eye across a contents page. */
const ELLIPSIS_PATTERN = /(?<!\.\s?)(?:\. \. \.|\.\.\.)(?!\s?\.\s?\.)|\u2026/gu;
const DASH_PATTERN = /[-\u2013\u2014]/gu;
const EM_DASH_PATTERN = /\u2014/gu;

function isInlineSpace(char: string): boolean {
  return char === " " || char === "\t" || char === "\u00a0" || char === "\u202f";
}

function prevChar(text: string, index: number): string {
  let cursor = index - 1;
  while (cursor >= 0 && /\s/u.test(text.charAt(cursor))) cursor -= 1;
  return cursor >= 0 ? text.charAt(cursor) : "";
}

function nextChar(text: string, index: number): string {
  let cursor = index + 1;
  while (cursor < text.length && /\s/u.test(text.charAt(cursor))) cursor += 1;
  return cursor < text.length ? text.charAt(cursor) : "";
}

function isNumericRange(text: string, index: number): boolean {
  return /\d/u.test(prevChar(text, index)) && /\d/u.test(nextChar(text, index));
}

function scanDoubleQuotes(
  text: string,
  emit: (groupKey: string, formId: string, start: number, end: number) => void,
): void {
  for (const match of text.matchAll(DOUBLE_QUOTE_PATTERN)) {
    const start = match.index;
    if (start === undefined) continue;
    const formId = match[0] === STRAIGHT_DOUBLE ? "straight" : "curly";
    emit(DOUBLE_QUOTES, formId, start, start + 1);
  }
}

function scanApostrophes(
  text: string,
  emit: (groupKey: string, formId: string, start: number, end: number) => void,
): void {
  for (const match of text.matchAll(APOSTROPHE_PATTERN)) {
    const start = match.index;
    if (start === undefined) continue;
    const formId = match[0] === STRAIGHT_APOSTROPHE ? "straight" : "curly";
    emit(APOSTROPHES, formId, start, start + 1);
  }
}

function scanOuterQuotes(
  text: string,
  emit: (groupKey: string, formId: string, start: number, end: number) => void,
): void {
  for (const match of text.matchAll(OUTER_QUOTE_PATTERN)) {
    const start = match.index;
    if (start === undefined) continue;
    const before = start > 0 ? text.charAt(start - 1) : "";
    if (/[\p{L}\p{N}]/u.test(before)) continue;
    const after = text.charAt(start + 1);
    if (after.length === 0 || /[\s.,;:!?]/u.test(after)) continue;
    const formId =
      match[0] === STRAIGHT_DOUBLE || match[0] === CURLY_DOUBLE_OPEN ? "double" : "single";
    emit(OUTER_QUOTES, formId, start, start + 1);
  }
}

function dashForm(char: string): string | null {
  if (char === "-") return "hyphen";
  if (char === EN_DASH) return "en-dash";
  if (char === EM_DASH) return "em-dash";
  return null;
}

function scanDashRole(
  text: string,
  emit: (groupKey: string, formId: string, start: number, end: number) => void,
): void {
  for (const match of text.matchAll(DASH_PATTERN)) {
    const start = match.index;
    if (start === undefined) continue;
    const char = match[0];
    if (char === "-") {
      const before = start > 0 ? text.charAt(start - 1) : "";
      const after = start + 1 < text.length ? text.charAt(start + 1) : "";
      if (before === "-" || after === "-") continue;
      if (!isInlineSpace(before) || !isInlineSpace(after)) continue;
    } else if (start === 0 || start + 1 >= text.length) {
      continue;
    }
    if (isNumericRange(text, start)) continue;
    const formId = dashForm(char);
    if (formId === null) continue;
    emit(DASH_ROLE, formId, start, start + 1);
  }
}

function scanEmDashSpacing(
  text: string,
  emit: (groupKey: string, formId: string, start: number, end: number) => void,
): void {
  for (const match of text.matchAll(EM_DASH_PATTERN)) {
    const start = match.index;
    if (start === undefined) continue;
    if (isNumericRange(text, start)) continue;
    const before = start > 0 ? text.charAt(start - 1) : "";
    const after = start + 1 < text.length ? text.charAt(start + 1) : "";
    const spaced = isInlineSpace(before) || isInlineSpace(after);
    if (!spaced) {
      emit(EM_DASH_SPACING, "unspaced", start, start + 1);
      continue;
    }
    let spanStart = start;
    let spanEnd = start + 1;
    while (spanStart > 0 && isInlineSpace(text.charAt(spanStart - 1))) spanStart -= 1;
    while (spanEnd < text.length && isInlineSpace(text.charAt(spanEnd))) spanEnd += 1;
    emit(EM_DASH_SPACING, "spaced", spanStart, spanEnd);
  }
}

function scanEllipsis(
  text: string,
  emit: (groupKey: string, formId: string, start: number, end: number) => void,
): void {
  const forms: Record<string, string> = {
    "...": "three-dots",
    ". . .": "spaced-dots",
    [ELLIPSIS_CHAR]: "ellipsis",
  };
  for (const match of text.matchAll(ELLIPSIS_PATTERN)) {
    const start = match.index;
    if (start === undefined) continue;
    const formId = forms[match[0]];
    if (formId === undefined) continue;
    emit(ELLIPSIS, formId, start, start + match[0].length);
  }
}

/** The registered scanner: every typography group plus the serial-comma series. */
export const TYPOGRAPHY_SCANNER: VariantScanner = {
  family: "typography",
  scan(text, emit) {
    scanDoubleQuotes(text, emit);
    scanApostrophes(text, emit);
    scanOuterQuotes(text, emit);
    scanDashRole(text, emit);
    scanEmDashSpacing(text, emit);
    scanEllipsis(text, emit);
    scanSerialComma(text, emit);
  },
};
