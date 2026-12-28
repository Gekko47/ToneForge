/**
 * Abbreviation definition detection for S3 consistency (Batch 25 / R:B2.5).
 *
 * Finds `Full Name (ABBR)` and `ABBR (Full Name)` definitions in one pass per
 * node. Pure and node-local: the shared tally owns document offsets, exemptions
 * and groups.
 */
import { excludedFromConsistency } from "../protection";
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import {
  CLAUSE_STOP_WORDS,
  buildExpansion,
  isAbbreviation,
  isExpansionGap,
  normaliseAbbreviation,
  normaliseExpansion,
  tokenizeWords,
  type ExpansionRange,
  type WordToken,
} from "./abbreviationLexicon";

export const ABBREVIATION_EXPANSION_PREFIX = "abbreviation:expansion:";
export const ABBREVIATION_SHORT_PREFIX = "abbreviation:short:";
export const ABBREVIATION_DRIFT_PREFIX = "abbreviation:drift:";
export const DEFINED_FORM_ID = "defined";

export type AbbreviationEmit = (
  nodeIndex: number,
  groupKey: string,
  formId: string,
  start: number,
  end: number,
) => void;

export interface AbbreviationDefinition {
  readonly nodeIndex: number;
  readonly siteStart: number;
  readonly siteEnd: number;
  readonly abbreviation: string;
  readonly abbreviationKey: string;
  readonly expansion: string;
  readonly expansionKey: string;
  readonly expansionStart: number;
  readonly expansionEnd: number;
}

const PAREN_PATTERN = /\(([^()\n]{1,80})\)/gu;
const ONLY_WHITESPACE_PATTERN = /^\s*$/u;
/** "(BR-104)" and "(FTI-03)" are exhibits, not short forms. */
const EXHIBIT_PATTERN = /-\d|\d{2}/u;

const lettersOf = (short: string): string => short.replace(/[^\p{L}]/gu, "").toLowerCase();

/** The words must give the letters in order: "extension of time" gives EOT. */
export function initialsMatch(words: string, short: string): boolean {
  const letters = lettersOf(short);
  let at = 0;
  for (const word of words.toLowerCase().match(/\p{L}+/gu) ?? []) {
    if (word.charAt(0) === letters[at]) at += 1;
  }
  return at === letters.length;
}

/** "quality assurance" can give QAS, and "aluminium" the second letter of "ACM". */
function lettersMatch(words: string, short: string): boolean {
  const letters = lettersOf(short);
  if (!words.toLowerCase().startsWith(letters.charAt(0))) return false;
  let at = 0;
  for (const letter of words.toLowerCase()) if (letter === letters[at]) at += 1;
  return at === letters.length;
}

/**
 * The part of a phrase that a short form stands for, or null where it stands for none of it:
 * "above the target (MSY)" and "RSH (emphasis added)" define nothing.
 */
function ownWords(text: string, range: ExpansionRange, short: string): ExpansionRange | null {
  if (EXHIBIT_PATTERN.test(short)) return null;
  const from = tokenizeWords(range.text)
    .map((token) => ({
      start: range.start + token.start,
      end: range.end,
      text: text.slice(range.start + token.start, range.end),
    }))
    .reverse();
  return (
    from.find((words) => initialsMatch(words.text, short)) ??
    from.find((words) => words.text.includes(" ") && lettersMatch(words.text, short)) ??
    null
  );
}

function precedingExpansion(
  text: string,
  tokens: readonly WordToken[],
  parenStart: number,
): ExpansionRange | null {
  let cursor = parenStart - 1;
  while (cursor >= 0 && /\s/u.test(text.charAt(cursor))) cursor -= 1;
  if (cursor < 0) return null;
  const lastIndex = tokens.findIndex((token) => token.end === cursor + 1);
  if (lastIndex < 0) return null;
  const run: WordToken[] = [];
  let index = lastIndex;
  while (index >= 0 && run.length < 6) {
    const token = tokens[index];
    if (token === undefined) break;
    if (CLAUSE_STOP_WORDS.has(token.text.toLowerCase())) break;
    if (run.length > 0) {
      const next = run[0];
      if (next === undefined || !isExpansionGap(text.slice(token.end, next.start))) break;
    }
    run.unshift(token);
    index -= 1;
  }
  return buildExpansion(text, run);
}

function precedingAbbreviation(
  text: string,
  parenStart: number,
): { start: number; end: number; text: string } | null {
  let end = parenStart;
  while (end > 0 && /\s/u.test(text.charAt(end - 1))) end -= 1;
  let start = end;
  while (start > 0 && /[A-Za-z0-9&./-]/u.test(text.charAt(start - 1))) start -= 1;
  if (start === end) return null;
  if (start > 0 && /[\p{L}\p{N}]/u.test(text.charAt(start - 1))) return null;
  const word = text.slice(start, end);
  if (!isAbbreviation(word)) return null;
  return { start, end, text: word };
}

function parentheticalExpansion(content: string, contentStart: number): ExpansionRange | null {
  if (content.trim().length === 0) return null;
  const tokens = tokenizeWords(content);
  const first = tokens[0];
  const last = tokens[tokens.length - 1];
  if (first === undefined || last === undefined) return null;
  if (!ONLY_WHITESPACE_PATTERN.test(content.slice(0, first.start))) return null;
  if (!ONLY_WHITESPACE_PATTERN.test(content.slice(last.end))) return null;
  const range = buildExpansion(content, tokens);
  if (range === null) return null;
  return { start: contentStart + range.start, end: contentStart + range.end, text: range.text };
}

/** All abbreviation definitions in one node's text, in order. */
export function findAbbreviationDefinitions(
  text: string,
  nodeIndex: number,
): AbbreviationDefinition[] {
  const definitions: AbbreviationDefinition[] = [];
  if (text.length === 0) return definitions;
  const tokens = tokenizeWords(text);
  for (const match of text.matchAll(PAREN_PATTERN)) {
    const parenStart = match.index;
    const content = match[1];
    if (parenStart === undefined || content === undefined) continue;
    const parenEnd = parenStart + match[0].length;
    const contentStart = parenStart + 1;
    const trimmed = content.trim();
    if (trimmed.length === 0) continue;
    if (isAbbreviation(trimmed)) {
      const before = precedingExpansion(text, tokens, parenStart);
      const expansion = before === null ? null : ownWords(text, before, trimmed);
      if (expansion === null) continue;
      definitions.push({
        nodeIndex,
        siteStart: expansion.start,
        siteEnd: parenEnd,
        abbreviation: trimmed,
        abbreviationKey: normaliseAbbreviation(trimmed),
        expansion: expansion.text,
        expansionKey: normaliseExpansion(expansion.text),
        expansionStart: expansion.start,
        expansionEnd: expansion.end,
      });
      continue;
    }
    const inside = parentheticalExpansion(content, contentStart);
    if (inside === null) continue;
    const abbreviation = precedingAbbreviation(text, parenStart);
    if (abbreviation === null) continue;
    const expansion = ownWords(text, inside, abbreviation.text);
    if (expansion === null) continue;
    definitions.push({
      nodeIndex,
      siteStart: abbreviation.start,
      siteEnd: parenEnd,
      abbreviation: abbreviation.text,
      abbreviationKey: normaliseAbbreviation(abbreviation.text),
      expansion: expansion.text,
      expansionKey: normaliseExpansion(expansion.text),
      expansionStart: expansion.start,
      expansionEnd: expansion.end,
    });
  }
  return definitions.sort((left, right) => left.siteStart - right.siteStart);
}

/** Definitions across every examined node, in document order. */
export function collectAbbreviationDefinitions(
  nodes: readonly DocumentNode[],
): AbbreviationDefinition[] {
  const definitions: AbbreviationDefinition[] = [];
  nodes.forEach((node, nodeIndex) => {
    if (excludedFromConsistency(node)) return;
    const text = node.text ?? "";
    if (text.length === 0) return;
    findAbbreviationDefinitions(text, nodeIndex).forEach((definition) => {
      definitions.push(definition);
    });
  });
  return definitions;
}
