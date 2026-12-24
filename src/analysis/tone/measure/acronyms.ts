/**
 * Acronym token spans for measured tone features.
 *
 * A short all-capitals token is read as an acronym unless its whole line is
 * written in capitals (a heading such as `SCOPE OF THE WORKS`), where capitals
 * carry no information. Linear in text and token count.
 */
import type { WordToken } from "./tokenise";

export interface AcronymSpan {
  readonly start: number;
  readonly end: number;
}

const LINE = /[^\r\n]+/g;
const LOWERCASE = /[a-z]/;
const CAPITAL_WORDS = /[A-Z]{2,}[^A-Za-z]+[A-Z]{2,}/;

function isAcronymSurface(text: string): boolean {
  if (text.length < 2 || text.length > 6) return false;
  let index = 0;
  while (index < text.length) {
    const code = text.charCodeAt(index);
    if (code < 65 || code > 90) return false;
    index += 1;
  }
  return true;
}

/** Lines of two or more capitalised words with no lower-case letter at all. */
function capitalisedLines(text: string): AcronymSpan[] {
  return Array.from(text.matchAll(LINE))
    .filter(([line]) => !LOWERCASE.test(line) && CAPITAL_WORDS.test(line))
    .map((match) => ({ start: match.index, end: match.index + match[0].length }));
}

/** Acronym token spans, in document order. */
export function acronymSpans(text: string, tokens: readonly WordToken[]): AcronymSpan[] {
  const headings = capitalisedLines(text);
  const spans: AcronymSpan[] = [];
  let cursor = 0;
  tokens.forEach((token) => {
    while (cursor < headings.length && (headings[cursor]?.end ?? 0) <= token.start) cursor += 1;
    const heading = headings[cursor];
    if (heading !== undefined && heading.start <= token.start) return;
    if (isAcronymSurface(token.text)) spans.push({ start: token.start, end: token.end });
  });
  return spans;
}
