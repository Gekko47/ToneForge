/**
 * Later-form drift for S3 abbreviation consistency (Batch 25 / R:B2.5).
 *
 * Finds later occurrences of a defined expansion whose surface differs from the
 * definition only by singular/plural number, hyphenation or possessive. Pure
 * and node-local: the shared tally owns document offsets, exemptions and groups.
 */
import { excludedFromConsistency } from "../protection";
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import { normaliseExpansion } from "./abbreviationLexicon";
import { ABBREVIATION_DRIFT_PREFIX, type AbbreviationDefinition } from "./abbreviationDefinitions";

export interface AbbreviationDriftHit {
  readonly nodeIndex: number;
  readonly groupKey: string;
  readonly formId: string;
  readonly start: number;
  readonly end: number;
}

const TOKEN_PATTERN = /[\p{L}]+(?:['’][\p{L}]+)*/gu;
const LETTER_RUN_PATTERN = /\p{L}+/gu;
const POSSESSIVE_SUFFIX_PATTERN = /['’]s$/iu;
const ALLOWED_GAP_PATTERN = /^[\s\-]*$/u;

interface Part {
  readonly text: string;
  readonly start: number;
  readonly end: number;
  readonly possessive: boolean;
  readonly breakBefore: boolean;
}

function nodeParts(text: string): Part[] {
  const parts: Part[] = [];
  let previousEnd = -1;
  for (const match of text.matchAll(TOKEN_PATTERN)) {
    const tokenStart = match.index;
    if (tokenStart === undefined) continue;
    const tokenText = match[0];
    const tokenEnd = tokenStart + tokenText.length;
    const gapBeforeToken = previousEnd < 0 ? "" : text.slice(previousEnd, tokenStart);
    const breakBefore = previousEnd >= 0 && !ALLOWED_GAP_PATTERN.test(gapBeforeToken);
    const possessive = POSSESSIVE_SUFFIX_PATTERN.test(tokenText) && tokenText.length > 2;
    const base = possessive ? tokenText.slice(0, -2) : tokenText;
    const runs = [...base.matchAll(LETTER_RUN_PATTERN)];
    runs.forEach((run, index) => {
      const runStart = tokenStart + (run.index ?? 0);
      const runEnd = runStart + run[0].length;
      const isLast = index === runs.length - 1;
      parts.push({
        text: run[0].toLowerCase(),
        start: runStart,
        end: isLast && possessive ? tokenEnd : runEnd,
        possessive: isLast && possessive,
        breakBefore: index === 0 ? breakBefore : false,
      });
    });
    previousEnd = tokenEnd;
  }
  return parts;
}

interface ExpansionEntry {
  readonly key: string;
  readonly parts: readonly string[];
  readonly hyphenated: boolean;
}

function expansionEntries(definitions: readonly AbbreviationDefinition[]): ExpansionEntry[] {
  const seen = new Map<string, ExpansionEntry>();
  definitions.forEach((definition) => {
    if (seen.has(definition.expansionKey)) return;
    const parts = nodeParts(definition.expansion).map((part) => part.text);
    if (parts.length < 2) return;
    seen.set(definition.expansionKey, {
      key: definition.expansionKey,
      parts,
      hyphenated: definition.expansion.includes("-"),
    });
  });
  return [...seen.values()];
}

function bucketEntries(entries: readonly ExpansionEntry[]): Map<string, ExpansionEntry[]> {
  const index = new Map<string, ExpansionEntry[]>();
  entries
    .slice()
    .sort(
      (left, right) => right.parts.length - left.parts.length || left.key.localeCompare(right.key),
    )
    .forEach((entry) => {
      const first = entry.parts[0];
      if (first === undefined) return;
      const bucket = index.get(first) ?? [];
      bucket.push(entry);
      index.set(first, bucket);
    });
  return index;
}

function pluralForms(word: string): string[] {
  const forms = [`${word}s`, `${word}es`];
  if (word.endsWith("y") && word.length > 1) forms.push(`${word.slice(0, -1)}ies`);
  return forms;
}

function lastRelation(expected: string, actual: string): "same" | "number" | null {
  if (expected === actual) return "same";
  if (pluralForms(expected).includes(actual)) return "number";
  if (pluralForms(actual).includes(expected)) return "number";
  return null;
}

interface MatchedPhrase {
  readonly endIndex: number;
  readonly kinds: readonly string[];
  readonly start: number;
  readonly end: number;
}

function matchEntry(
  text: string,
  parts: readonly Part[],
  startIndex: number,
  entry: ExpansionEntry,
): MatchedPhrase | null {
  const count = entry.parts.length;
  if (startIndex + count > parts.length) return null;
  const kinds = new Set<string>();
  let offset = 0;
  while (offset < count) {
    const part = parts[startIndex + offset];
    const expected = entry.parts[offset];
    if (part === undefined || expected === undefined) return null;
    if (offset > 0 && part.breakBefore) return null;
    const isLast = offset === count - 1;
    if (isLast) {
      const relation = lastRelation(expected, part.text);
      if (relation === null) return null;
      if (relation === "number") kinds.add("number");
    } else if (part.text !== expected) {
      return null;
    }
    if (part.possessive) kinds.add("possessive");
    offset += 1;
  }
  const first = parts[startIndex];
  const last = parts[startIndex + count - 1];
  if (first === undefined || last === undefined) return null;
  const surface = text.slice(first.start, last.end);
  if (surface.includes("-") !== entry.hyphenated) kinds.add("hyphenation");
  return {
    endIndex: startIndex + count,
    kinds: [...kinds].sort(),
    start: first.start,
    end: last.end,
  };
}

function overlaps(
  ranges: readonly { readonly start: number; readonly end: number }[],
  start: number,
  end: number,
): boolean {
  return ranges.some((range) => start < range.end && range.start < end);
}

/** Later defined-term drift occurrences across every examined node. */
export function collectAbbreviationDrift(
  nodes: readonly DocumentNode[],
  definitions: readonly AbbreviationDefinition[],
): AbbreviationDriftHit[] {
  const entries = expansionEntries(definitions);
  if (entries.length === 0) return [];
  const index = bucketEntries(entries);
  const definedKeys = new Set(definitions.map((definition) => definition.expansionKey));
  const hits: AbbreviationDriftHit[] = [];

  nodes.forEach((node, nodeIndex) => {
    if (excludedFromConsistency(node)) return;
    const text = node.text ?? "";
    if (text.length === 0) return;
    const claimed = definitions
      .filter((definition) => definition.nodeIndex === nodeIndex)
      .map((definition) => ({ start: definition.siteStart, end: definition.siteEnd }));
    const parts = nodeParts(text);
    let position = 0;
    while (position < parts.length) {
      const part = parts[position];
      if (part === undefined) break;
      const candidates = index.get(part.text) ?? [];
      let matched: MatchedPhrase | undefined;
      let matchedEntry: ExpansionEntry | undefined;
      for (const entry of candidates) {
        const phrase = matchEntry(text, parts, position, entry);
        if (phrase !== null) {
          matched = phrase;
          matchedEntry = entry;
          break;
        }
      }
      if (matched === undefined || matchedEntry === undefined) {
        position += 1;
        continue;
      }
      position = matched.endIndex;
      if (overlaps(claimed, matched.start, matched.end)) continue;
      if (matched.kinds.length === 0) continue;
      const surfaceKey = normaliseExpansion(text.slice(matched.start, matched.end));
      if (definedKeys.has(surfaceKey)) continue;
      claimed.push({ start: matched.start, end: matched.end });
      hits.push({
        nodeIndex,
        groupKey: `${ABBREVIATION_DRIFT_PREFIX}${matchedEntry.key}`,
        formId: matched.kinds.join("+"),
        start: matched.start,
        end: matched.end,
      });
    }
  });
  return hits;
}
