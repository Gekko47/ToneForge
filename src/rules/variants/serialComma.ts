/**
 * S4b report-only serial-comma detection (Batch 22 / D11, ADR-0154 R4).
 *
 * Counts simple three-or-more-item series as serial (`a, b, and c`) or
 * non-serial (`a, b and c`). An item is a single token or a short noun phrase
 * of at most four words, with no internal comma and no word from the closed
 * finite-verb list. The heuristic cannot prove a series, so callers classify
 * the findings as `possible_inconsistency` unless the profile declares an
 * explicit `serial` or `nonSerial` preference. Numeric ranges and quoted or
 * code-like spans are exempt through the shared exemption index.
 */
import type { VariantScanner } from "./types";
import { STOP_WORDS } from "./serialCommaLexicon";

export const SERIAL_COMMA_GROUP = "typography:serial-comma";

const TOKEN = /^[\p{L}\p{N}][\p{L}\p{N}'’-]*$/u;
const TOKEN_AT = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/uy;
const WORD_CHAR = /[\p{L}\p{N}'’-]/u;
const CONJUNCTION = /(?<![\p{L}\p{N}'’-])(and|or)(?![\p{L}\p{N}'’-])/giu;

/** A closed finite-verb list: a series item must not read as a clause. */
const BOUNDARY_CHARS: ReadonlySet<string> = new Set([
  ",",
  ".",
  ";",
  ":",
  "!",
  "?",
  "\n",
  "\r",
  "(",
  ")",
  "[",
  "]",
  "{",
  "}",
  '"',
  "\u201c",
  "\u201d",
  "\u2018",
]);

interface ItemSpan {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

function isInlineSpace(char: string): boolean {
  return char === " " || char === "\t" || char === "\u00a0" || char === "\u202f";
}

function isBoundary(char: string): boolean {
  return BOUNDARY_CHARS.has(char);
}

function trimEnd(text: string, lower: number, upper: number): number {
  let end = upper;
  while (end > lower && isInlineSpace(text.charAt(end - 1))) end -= 1;
  return end;
}

function wordsOf(text: string): string[] {
  return text
    .trim()
    .split(/[ \t\u00a0\u202f]+/u)
    .filter((word) => word.length > 0);
}

function wordsAreValid(words: readonly string[]): boolean {
  if (words.length === 0 || words.length > 4) return false;
  return words.every((word) => TOKEN.test(word) && !STOP_WORDS.has(word.toLowerCase()));
}

function itemAt(text: string, start: number, end: number): ItemSpan | null {
  const trimmedEnd = trimEnd(text, start, end);
  let trimmedStart = start;
  while (trimmedStart < trimmedEnd && isInlineSpace(text.charAt(trimmedStart))) {
    trimmedStart += 1;
  }
  const candidate = text.slice(trimmedStart, trimmedEnd);
  return wordsAreValid(wordsOf(candidate))
    ? { start: trimmedStart, end: trimmedEnd, text: candidate }
    : null;
}

interface WordSpan {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

function wordsEndingAt(text: string, lower: number, upper: number): WordSpan[] {
  const words: WordSpan[] = [];
  let cursor = trimEnd(text, lower, upper);
  while (words.length < 5) {
    while (cursor > lower && isInlineSpace(text.charAt(cursor - 1))) cursor -= 1;
    if (cursor <= lower) break;
    let wordStart = cursor;
    while (wordStart > lower && WORD_CHAR.test(text.charAt(wordStart - 1))) wordStart -= 1;
    const word = text.slice(wordStart, cursor);
    if (wordStart === cursor || !TOKEN.test(word)) break;
    words.unshift({ start: wordStart, end: cursor, text: word });
    cursor = wordStart;
    if (cursor > lower && !isInlineSpace(text.charAt(cursor - 1))) break;
  }
  return words;
}

/**
 * The item after the last finite verb in the first segment, if any.
 *
 * Only a clause-leading verb may be trimmed away ("He bought apples" -> the
 * item is "apples"). A long noun phrase with no verb is rejected rather than
 * truncated to its last four words, so a five-word item cannot pass as short.
 */
function suffixItem(text: string, start: number, end: number): ItemSpan | null {
  const trimmedEnd = trimEnd(text, start, end);
  const words = wordsEndingAt(text, start, trimmedEnd);
  let lastStop = -1;
  words.forEach((word, index) => {
    if (STOP_WORDS.has(word.text.toLowerCase())) lastStop = index;
  });
  if (lastStop >= 0 && lastStop === words.length - 1) return null;
  const first = words[lastStop + 1];
  if (first === undefined) return null;
  const candidateWords = words.slice(lastStop + 1).map((word) => word.text);
  if (!wordsAreValid(candidateWords)) return null;
  return {
    start: first.start,
    end: trimmedEnd,
    text: text.slice(first.start, trimmedEnd),
  };
}

function lastBoundary(text: string, before: number): number {
  let index = before - 1;
  while (index >= 0) {
    if (isBoundary(text.charAt(index))) return index;
    index -= 1;
  }
  return -1;
}

/** Comma-separated valid items ending at `itemEnd`, in document order. */
function precedingItems(text: string, itemEnd: number): ItemSpan[] {
  const items: ItemSpan[] = [];
  let end = trimEnd(text, 0, itemEnd);
  while (end > 0) {
    const boundary = lastBoundary(text, end);
    const segmentStart = boundary + 1;
    if (boundary >= 0 && text.charAt(boundary) === ",") {
      const item = itemAt(text, segmentStart, end);
      if (item === null) break;
      items.unshift(item);
      end = trimEnd(text, 0, boundary);
      continue;
    }
    const suffix = suffixItem(text, segmentStart, end);
    if (suffix !== null) items.unshift(suffix);
    break;
  }
  return items;
}

/** A verb or preposition ends the last item; a further "and" or "or" does not. */
function endsLastItem(word: string): boolean {
  const lower = word.toLowerCase();
  return lower !== "and" && lower !== "or" && STOP_WORDS.has(lower);
}

function finalItem(text: string, from: number): ItemSpan | null {
  let cursor = from;
  while (cursor < text.length && isInlineSpace(text.charAt(cursor))) cursor += 1;
  const start = cursor;
  const words: string[] = [];
  while (cursor < text.length) {
    TOKEN_AT.lastIndex = cursor;
    const match = TOKEN_AT.exec(text);
    if (match === null || (words.length > 0 && endsLastItem(match[0]))) break;
    words.push(match[0]);
    if (words.length > 4) return null;
    cursor = TOKEN_AT.lastIndex;
    let next = cursor;
    while (next < text.length && isInlineSpace(text.charAt(next))) next += 1;
    if (next === cursor || next >= text.length) break;
    TOKEN_AT.lastIndex = next;
    const following = TOKEN_AT.exec(text);
    if (following === null || endsLastItem(following[0])) break;
    cursor = next;
  }
  if (!wordsAreValid(words)) return null;
  return { start, end: cursor, text: text.slice(start, cursor) };
}

/** "The Claimant, through its agents and staff, …" is an aside, not a list. */
const OPENS_ASIDE =
  /^(?:through|with|without|in|on|at|by|as|for|from|to|of|under|over|after|before|during|including|such|even|not|but|if|when|while|where|which|who|that|like|unlike|despite|among|since|until|together)(?!\p{L})/iu;
/** Authors and places in a reference are listed as their publisher lists them. */
const NAMED = /^\p{Lu}[\p{L}'’-]*(?:\s+\p{Lu}[\p{L}'’-]*)*$/u;

function isList(items: readonly ItemSpan[], last: ItemSpan): boolean {
  const all = [...items, last].map((item) => item.text);
  // "paragraphs 16, 23, and 94" and "(7,500, or 61%)" are figures.
  if (all.some((item) => /\d/u.test(item))) return false;
  return (
    !all.slice(1).every((item) => NAMED.test(item)) || all.every((item) => !item.includes(" "))
  );
}

function scanSerialSeries(
  text: string,
  emit: (formId: string, start: number, end: number) => void,
) {
  let lastEmittedEnd = 0;
  for (const found of text.matchAll(CONJUNCTION)) {
    const cStart = found.index;
    if (cStart === undefined) continue;
    const cEnd = cStart + found[0].length;
    let beforeSpaces = cStart;
    while (beforeSpaces > 0 && isInlineSpace(text.charAt(beforeSpaces - 1))) beforeSpaces -= 1;
    if (beforeSpaces === cStart) continue;
    const serial = text.charAt(beforeSpaces - 1) === ",";
    const itemEnd = trimEnd(text, 0, serial ? beforeSpaces - 1 : beforeSpaces);
    if (itemEnd <= 0) continue;
    const items = precedingItems(text, itemEnd);
    if (items.length < 2) continue;
    const last = finalItem(text, cEnd);
    if (last === null) continue;
    if (items.slice(1).some((item) => OPENS_ASIDE.test(item.text)) || !isList(items, last))
      continue;
    const first = items[0];
    if (first === undefined || first.start < lastEmittedEnd) continue;
    const formId = serial ? "serial" : "nonSerial";
    emit(formId, first.start, last.end);
    lastEmittedEnd = last.end;
  }
}

/** Scan one node's text for simple serial and non-serial three-item series. */
export function scanSerialComma(
  text: string,
  emit: (groupKey: string, formId: string, start: number, end: number) => void,
): void {
  scanSerialSeries(text, (formId, start, end) => {
    emit(SERIAL_COMMA_GROUP, formId, start, end);
  });
}

/** The serial-comma scanner is folded into the typography family adapter. */
export const SERIAL_COMMA_SCANNER: VariantScanner = {
  family: "typography",
  scan: scanSerialComma,
};
