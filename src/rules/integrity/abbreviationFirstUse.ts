/**
 * Every abbreviation is spelled out where it is first used (ST-5).
 *
 * One finding per abbreviation: never spelled out, spelled out after its first use, or
 * spelled out only after the full words have already been in use. Which abbreviation an
 * expansion belongs to is `language/variantAbbreviations`' business, not this check's.
 */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import { readableText, reportPlace, type ReadableText, type ReportedPlace } from "../reportPlace";
import { findAbbreviationDefinitions } from "../variants/abbreviationDefinitions";
import { KNOWN_ABBREVIATIONS } from "./knownAbbreviations";

export const FIRST_USE_RULE_ID = "integrity/abbreviationFirstUse";
export const FIRST_USE_CATEGORY = "integrity.abbreviationFirstUse";
const REASON = "Only you know the full words. Edit the first use in Word.";

/** Two to seven capitals, or "EoT", with a plural or possessive ending left out of the span. */
const ABBREVIATION =
  /(?<![\p{L}\p{N}/&.\-–'’@#])(\p{Lu}(?:o\p{Lu}{1,3}|(?:&?\p{Lu}){1,6}))(?=(?:['’]?s)?(?![\p{L}\p{N}/&\-–@]|[.]\p{L}))/gu;
/** Two in a row, or one beside a number, is a title, a name or a reference, not an abbreviation. */
const CAPITALS_BESIDE = /(?:\p{Lu}{2,}[\s,]+)$/u;
/** "J&B Ltd" is a company's name, not an abbreviation. */
const COMPANY_AFTER = /^\s+(?:Ltd|Limited|LLP|LLC|plc|PLC|Inc|GmbH|Pty)\b/u;
const REFERENCE_AFTER = /^\s?[-:]?\s?\d|^\s+\p{Lu}{2,}(?![\p{Ll}])/u;
const ROMAN = /^(?=[IVXLCDM])(?:X{0,3})(?:IX|IV|V?I{0,3})$/u;
/** (“EOT”), (the “EOT”), (hereafter EOT), (EOT). */
const BRACKETED =
  /\(\s*(?:(?:the|hereafter|hereinafter|herein|or|abbreviated to|known as|referred to as|collectively|together)[\s,:]+)*["'“”‘’]?(\p{Lu}(?:o\p{Lu}{1,3}|(?:&?\p{Lu}){1,6}))s?["'“”‘’]?\s*\)/gu;
const STATED =
  /["'“”‘’]?(?<![\p{L}\p{N}])(\p{Lu}(?:o\p{Lu}{1,3}|(?:&?\p{Lu}){1,6}))["'“”‘’]?\s+(?:means|stands for|is short for|is an abbreviation (?:of|for)|refers to)\b/gu;
/** A glossary line: EOT, then its words. */
const GLOSSARY_LINE =
  /^\s*["“]?(\p{Lu}(?:o\p{Lu}{1,3}|(?:&?\p{Lu}){1,6}))["”]?\s*(?:[-–—:=]|\t)\s*(?:the\s+)?\p{L}[\p{L}'’-]*(?:\s+\S+)+/u;
const ONLY_ABBREVIATION = /^\s*["“]?(\p{Lu}(?:o\p{Lu}{1,3}|(?:&?\p{Lu}){1,6}))["”]?\s*$/u;

/** Every pattern above needs this, and most paragraphs do not have it. */
const HAS_CAPITALS = /\p{Lu}[&o]?\p{Lu}/u;

interface Place {
  readonly entry: ReadableText;
  readonly order: number;
  readonly start: number;
  readonly end: number;
}

/** "extension of time" could give EOT or ET; the words must give the letters in order. */
export function initialsMatch(words: string, short: string): boolean {
  const letters = short.replace(/[^\p{Lu}]/gu, "").toLowerCase();
  const initials = (words.toLowerCase().match(/\p{L}+/gu) ?? []).map((word) => word.charAt(0));
  let at = 0;
  initials.forEach((initial) => {
    if (initial === letters[at]) at += 1;
  });
  return at === letters.length;
}

/** "new extension of time" for EOT: only the words that give the letters. */
function ownWords(words: string, short: string): string {
  const all = words.split(/\s+/u);
  const starts = all.map((_word, i) => all.slice(i).join(" "));
  return starts.reverse().find((shorter) => initialsMatch(shorter, short)) ?? words;
}

interface Definition extends Place {
  /** The full words, where this check can read them. */
  readonly words: string | null;
}

/** The first place each abbreviation is spelled out; a glossary counts wherever it stands. */
function definitionsIn(entries: readonly ReadableText[]) {
  const first = new Map<string, Definition>();
  const glossary = new Set<string>();
  entries.forEach((entry, order) => {
    const { text } = entry;
    if (!HAS_CAPITALS.test(text)) return;
    const note = (short: string, start: number, end: number, words: string | null): void => {
      const known = first.get(short);
      if (known !== undefined && (known.order < order || known.start <= start)) return;
      first.set(short, { entry, order, start, end, words });
    };
    findAbbreviationDefinitions(text, order).forEach((d) =>
      note(d.abbreviation, d.siteStart, d.siteEnd, ownWords(d.expansion, d.abbreviation)),
    );
    for (const match of text.matchAll(BRACKETED)) {
      const before = text.slice(0, match.index);
      if (!/[\p{L}\p{N}"”'’]\s*$/u.test(before)) continue;
      const known = first.get(match[1] ?? "");
      if (known?.order === order) continue;
      note(match[1] ?? "", match.index, match.index + match[0].length, null);
    }
    for (const match of text.matchAll(STATED)) {
      note(match[1] ?? "", match.index, match.index + match[0].length, null);
    }
    // "ABC (Alpha Beta Company)" where the words hold a figure or a longer run.
    for (const match of text.matchAll(
      /(?<![\p{L}\p{N}])(\p{Lu}{2,7})s?(?:\s+\p{Lu}\p{Ll}+)?\s+\(([^()]{5,120})\)/gu,
    )) {
      if (!initialsMatch(match[2] ?? "", match[1] ?? "")) continue;
      note(match[1] ?? "", match.index, match.index + match[0].length, null);
    }
    const line = GLOSSARY_LINE.exec(text)?.[1];
    if (line !== undefined) glossary.add(line);
    // A glossary set out as a table arrives one cell at a time.
    const cell = ONLY_ABBREVIATION.exec(text)?.[1];
    if (cell !== undefined && initialsMatch(entries[order + 1]?.text ?? "", cell)) {
      glossary.add(cell);
    }
  });
  return { first, glossary };
}

const isCapitals = (text: string): boolean => !/\p{Ll}/u.test(text);

/** The first use of each abbreviation in running text. */
function usesIn(entries: readonly ReadableText[]): Map<string, Place> {
  const first = new Map<string, Place>();
  entries.forEach((entry, order) => {
    const { node, text, quoted } = entry;
    if (!HAS_CAPITALS.test(text)) return;
    if (node.type === "heading" || node.type === "caption" || isCapitals(text)) return;
    if (node.protectionReason === "caption") return;
    for (const match of text.matchAll(ABBREVIATION)) {
      const short = match[1] ?? "";
      const start = match.index;
      const end = start + short.length;
      if (first.has(short) || ROMAN.test(short) || quoted(start, end)) continue;
      // "[2020] EWCA Civ 12" is how a case is cited.
      if (/\[\d{4}\]\s$/u.test(text.slice(0, start))) continue;
      if (CAPITALS_BESIDE.test(text.slice(0, start))) continue;
      const after = text.slice(end);
      if (REFERENCE_AFTER.test(after) || COMPANY_AFTER.test(after)) continue;
      first.set(short, { entry, order, start, end });
    }
  });
  return first;
}

const isBefore = (a: Place, b: Place): boolean =>
  a.order < b.order || (a.order === b.order && a.end <= b.start);

/** The first two places the full words appear before they are given a short form. */
function wordsBefore(entries: readonly ReadableText[], definition: Definition): Place | null {
  const words = definition.words?.toLowerCase();
  if (words === undefined || !words.includes(" ")) return null;
  const found = entries.slice(0, definition.order).flatMap((entry, order) => {
    if (entry.node.type === "heading" || entry.node.protectionReason === "caption") return [];
    const start = entry.text.toLowerCase().indexOf(words);
    if (start < 0 || entry.quoted(start, start + words.length)) return [];
    return [{ entry, order, start, end: start + words.length }];
  });
  return found.length < 2 ? null : (found[0] ?? null);
}

export function findAbbreviationFirstUse(
  nodes: readonly DocumentNode[],
  exceptions: readonly string[] = [],
): ReportedPlace[] {
  const entries = readableText(nodes);
  const uses = usesIn(entries);
  const { first, glossary } = definitionsIn(entries);
  const allowed = new Set(exceptions.map((entry) => entry.trim().toUpperCase()));
  const findings: ReportedPlace[] = [];
  const report = (short: string, place: Place, message: string): void => {
    const finding = reportPlace({
      ruleId: FIRST_USE_RULE_ID,
      category: FIRST_USE_CATEGORY,
      node: place.entry.node,
      start: place.start,
      end: place.end,
      message,
      classification: "possible_inconsistency",
      correctionReason: REASON,
      group: short,
    });
    if (finding !== null) findings.push(finding);
  };
  new Set([...uses.keys(), ...first.keys()]).forEach((short) => {
    if (KNOWN_ABBREVIATIONS.has(short) || allowed.has(short.toUpperCase()) || glossary.has(short))
      return;
    const use = uses.get(short);
    const definition = first.get(short);
    if (definition === undefined) {
      if (use !== undefined) report(short, use, `"${short}" is never spelled out.`);
      return;
    }
    if (use !== undefined && isBefore(use, definition)) {
      report(short, use, `"${short}" is used here before it is spelled out.`);
      return;
    }
    const late = wordsBefore(entries, definition);
    if (late !== null) {
      const words = definition.words ?? "";
      report(short, late, `"${words}" is used here before "${short}" is introduced for it.`);
    }
  });
  return findings.sort((left, right) => left.range.start - right.range.start);
}
