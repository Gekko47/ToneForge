/**
 * Defined-term detection for S2 capitalisation consistency (Batch 24 / R:B2.4).
 *
 * Recognises `("X")`, `(the "X")`, `"X" means` and `X (the "Y")` definitions
 * and matches later occurrences of a defined term case-insensitively without
 * crossing punctuation or extra words.
 */
import { MEANS_PATTERNS, PAREN_PATTERNS } from "./capitalisationLexicon";

export interface DefinitionSite {
  readonly term: string;
  readonly normalized: string;
  readonly termStart: number;
  readonly termEnd: number;
  readonly siteStart: number;
  readonly siteEnd: number;
}

export interface TermDefinition extends DefinitionSite {
  readonly nodeIndex: number;
  readonly words: readonly string[];
}

export interface DefinitionToken {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

function normalizeTerm(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/gu, " ");
}

function precededByWord(text: string, parenIndex: number): boolean {
  let cursor = parenIndex - 1;
  while (cursor >= 0 && /\s/u.test(text.charAt(cursor))) cursor -= 1;
  return cursor >= 0 && /[\p{L}\p{N}]/u.test(text.charAt(cursor));
}

function isValidTerm(term: string): boolean {
  return term.length > 0 && term.trim() === term && /\p{L}/u.test(term);
}

/** All definition sites in one paragraph's text, in order. */
export function findDefinitions(text: string): DefinitionSite[] {
  const sites: DefinitionSite[] = [];
  // Every definition is quoted.
  if (!/["\u201c]/u.test(text)) return sites;
  const collect = (pattern: RegExp, paren: boolean): void => {
    for (const match of text.matchAll(pattern)) {
      const start = match.index;
      const term = match[1];
      if (start === undefined || term === undefined || !isValidTerm(term)) continue;
      if (paren && !precededByWord(text, start)) continue;
      const quoteOffset = match[0].search(/["\u201c]/u);
      if (quoteOffset < 0) continue;
      const termStart = start + quoteOffset + 1;
      sites.push({
        term,
        normalized: normalizeTerm(term),
        termStart,
        termEnd: termStart + term.length,
        siteStart: start,
        siteEnd: start + match[0].length,
      });
    }
  };
  PAREN_PATTERNS.forEach((pattern) => collect(pattern, true));
  MEANS_PATTERNS.forEach((pattern) => collect(pattern, false));
  return sites.sort((left, right) => left.termStart - right.termStart);
}

export function afterDefinition(
  nodeIndex: number,
  start: number,
  definition: TermDefinition,
): boolean {
  return (
    nodeIndex > definition.nodeIndex ||
    (nodeIndex === definition.nodeIndex && start >= definition.termEnd)
  );
}

/** Whitespace-flexible token matcher for later defined-term occurrences. */
export function matchDefinitionTokens(
  text: string,
  tokens: readonly DefinitionToken[],
  index: number,
  definition: TermDefinition,
): { start: number; end: number } | null {
  const count = definition.words.length;
  if (count === 0 || index + count > tokens.length) return null;
  const first = tokens[index];
  const last = tokens[index + count - 1];
  if (first === undefined || last === undefined) return null;
  let offset = 0;
  while (offset < count) {
    const token = tokens[index + offset];
    if (token === undefined || token.text.toLowerCase() !== definition.words[offset]) return null;
    if (offset > 0) {
      const previous = tokens[index + offset - 1];
      if (previous === undefined) return null;
      if (!/^\s+$/u.test(text.slice(previous.end, token.start))) return null;
    }
    offset += 1;
  }
  return { start: first.start, end: last.end };
}
