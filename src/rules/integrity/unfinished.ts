/**
 * Drafting leftovers: placeholders, notes to the author and doubled words (ST-15).
 *
 * "Error! Reference source not found" belongs to the numbering check, which reads the
 * same fields. Quoted words are left alone: a document may quote an unfinished one.
 */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import { readableText, reportPlace, type ReportedPlace } from "../reportPlace";
import { openPointsIn } from "./openPoints";

export const UNFINISHED_RULE_ID = "integrity/unfinished";
export const UNFINISHED_CATEGORY = "integrity.unfinished";
const REASON = "Only you know what belongs here. Edit it in Word.";

/** What an author writes in brackets to come back to. */
const TO_DO =
  "insert|enter|complete|delete|confirm|check|update|add|drafting note|note to (?:self|draft|author|editor)|to be (?:inserted|confirmed|completed|advised|agreed|added|updated)|tb[acd]|query";

const PLACEHOLDERS: readonly RegExp[] = [
  new RegExp(`[[<{]\\s*(?:${TO_DO})\\b[^\\]>}\\n]{0,120}[\\]>}]`, "giu"),
  new RegExp(
    `\\(\\s*(?:insert\\b|to be (?:inserted|confirmed|completed|advised)|drafting note|note to (?:self|draft))[^)\\n]{0,120}\\)`,
    "giu",
  ),
  /[[<{]\s*(?:(?:the )?(?:full )?(?:date|name|surname|first name|number|amount|title|address|figure|reference|ref|x+|[●•*?_.]))\s*[\]>}]/giu,
  /\[[^\]\n]{0,40}\bto (?:add|check|complete|confirm|follow|insert|provide|review|update)\b[^\]\n]{0,80}\]/giu,
  /\b(?:appendix|calculation|drawing|figure|paragraph|photograph|section|table)s? (?:is |are )?to follow(?=\.?\s*$)/giu,
  /^\s*(?:DRAFT\b|Draft (?:v(?:ersion)?\.? ?)?\d+\b)/gu,
  /\[(?:attach(?:ed)?|link|citation needed)\]/giu,
  /(?<![\p{L}\p{N}])NTD(?=\s*:)/gu,
  /\[\s*\]/gu,
  /(?<![\p{L}\p{N}./&-])(?:T\.B\.[ACD]\.?|TB[ACD]|TODO)(?![\p{L}\p{N}&-])/gu,
  /[£$€]\s?(?:X|[xX]{2,})(?:[.,][xX]+)*(?![\p{L}\p{N}])/gu,
  /(?<![\p{L}\p{N}])(?:XX+|xx+)(?:[-/. ](?:XX+|xx+|\d{2,4}))*(?![\p{L}\p{N}])/gu,
  /(?<![\p{L}\p{N}])[xX] (?:days|weeks|months|years|hours|per cent)\b/gu,
  /(?<![\p{L}\p{N}])(?:dd[/-]mm[/-]yy(?:yy)?)(?![\p{L}\p{N}])/giu,
  /\?{2,}/gu,
  /_{4,}/gu,
  // "£125,000.5": one figure after the point, unless a magnitude follows ("£1.5 million").
  /[£$€]\s?\d{1,3}(?:,\d{3})+\.\d(?!\d|[.,]\d|\s?(?:m|k|bn|million|billion|thousand)\b)/giu,
  /\binsert (?:the )?(?:[\p{L}]+ ){0,3}here\b/giu,
  /\blorem ipsum\b/giu,
  /\b(?:Click or tap|Click) (?:here )?to enter (?:text|a date)\b/giu,
];
/** Part XX and Article XXX are numerals; a blank beside "Signed" is where someone signs. */
/** "xix. xx. xxi." numbers a list. */
const NUMERALS_BESIDE = /\b[ivx]*[iv][ivx]*[.)]\s+x+$/u;
const NUMERAL_BEFORE =
  /\b(?:part|article|chapter|title|volume|book|section|annex|appendix|schedule|protocol|olympiad|size)\s+$/iu;
const NAME_BEFORE = /(?:^|\s)\p{Lu}\p{Ll}+\s$/u;
const SIGNATURE = /\b(?:signed|signature|dated?|name|witness|sworn|affirmed)\b/iu;

const DOUBLED = /(?<![\p{L}\p{N}'’@-])(\p{L}+)[ \u00a0]+(\1)(?![\p{L}\p{N}'’-])/giu;
/** "He had had", "said that that", "what it is is": good English, however it looks. */
const MAY_REPEAT = new Set(["had", "that"]);
/** Units heading two columns side by side. */
const UNIT = /^(?:oz|kg|km|mm|cm|lb|lbs|ft|sq|m|g|t|kt|mt|ha|kwh?|mwh?|gwh?)$/u;
const DETERMINER_NEXT = /^\s+(?:the|an?|he|she|it|they|we|i|his|her|their|there)\b/iu;
const VERB_REPEAT = new Set(["is", "was", "are", "were", "did", "do", "does"]);
const CLAUSE_BEFORE = /\b(?:it|he|she|they|we|you|i|who|this|that|there|one|\p{Lu}\p{L}+)\s+$/iu;

interface Leftover {
  readonly start: number;
  readonly end: number;
  readonly message: string;
  /** Tells findings on the same words apart; the words themselves unless given. */
  readonly group?: string;
}

/** Every placeholder has one of these, and most paragraphs have none. */
const MAY_HOLD =
  /[[<{(£$€]|\?\?|____|[xX][xX ]|T\.?B|TODO|[mM][/-][yY]|[Ii]nsert |[Ll]orem |to enter |to follow|NTD|D(?:RAFT|raft )/;

/** Whether any word may be followed by itself. */
function mayRepeat(text: string): boolean {
  const words = text.toLowerCase().split(/\s+/);
  return words.some((word, i) => {
    const next = words[i + 1];
    if (next === undefined) return false;
    if (word.charCodeAt(0) === next.charCodeAt(0)) return next.startsWith(word);
    // An opening bracket or quotation mark may stand before the first of the two.
    return !/^\p{L}/u.test(word) && next.startsWith(word.replace(/^[^\p{L}]+/u, "") || " ");
  });
}

/** A line to sign on, or one drawn across the page; "a gap of ____ metres" is a blank. */
function isRule(text: string, start: number, end: number): boolean {
  if (SIGNATURE.test(text)) return true;
  const inSentence =
    /(?:\p{Ll}|[£$€])\s?$/u.test(text.slice(0, start)) && !NAME_BEFORE.test(text.slice(0, start));
  return !inSentence && !/^\s?\p{Ll}/u.test(text.slice(end));
}

function placeholdersIn(text: string): Leftover[] {
  if (!MAY_HOLD.test(text)) return [];
  const found: Leftover[] = [];
  PLACEHOLDERS.forEach((pattern) => {
    for (const match of text.matchAll(pattern)) {
      const start = match.index;
      const end = start + match[0].length;
      if (found.some((other) => start < other.end && other.start < end)) continue;
      if (
        /^x+$/iu.test(match[0]) &&
        (NUMERAL_BEFORE.test(text.slice(0, start)) ||
          NUMERALS_BESIDE.test(text.slice(Math.max(0, start - 8), end)))
      )
        continue;
      if (match[0].startsWith("_") && isRule(text, start, end)) continue;
      const message = /^[£$€]/u.test(match[0])
        ? `"${match[0]}" has one decimal place, so a figure may be missing.`
        : `"${match[0].trim()}" looks like an unfinished passage.`;
      found.push({ start, end, message });
    }
  });
  return found;
}

/** A character with no width, left inside a word by a paste, hides the word from a search. */
function hiddenIn(text: string): Leftover[] {
  return [...text.matchAll(/\p{L}+(?:[\u200b\u2060\ufeff]+\p{L}+)+/gu)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
    message: `"${match[0].replace(/[\u200b\u2060\ufeff]/gu, "")}" has a hidden character inside it.`,
  }));
}

function doubledIn(text: string): Leftover[] {
  if (!mayRepeat(text)) return [];
  return [...text.matchAll(DOUBLED)].flatMap((match) => {
    const [whole, first = "", second = ""] = match;
    const word = first.toLowerCase();
    // "Baden Baden" is a name; "The the" is not.
    const after = text.slice(match.index + whole.length);
    // "told that that the works stopped" is a slip; "said that that was late" is not.
    const slip = word === "that" && DETERMINER_NEXT.test(after);
    if (/^\p{Lu}/u.test(second) || (MAY_REPEAT.has(word) && !slip) || UNIT.test(word)) return [];
    if (VERB_REPEAT.has(word) && CLAUSE_BEFORE.test(text.slice(0, match.index))) return [];
    return [
      {
        start: match.index,
        end: match.index + whole.length,
        message: `"${second}" is written twice in a row.`,
      },
    ];
  });
}

export function findUnfinishedText(nodes: readonly DocumentNode[]): ReportedPlace[] {
  return readableText(nodes).flatMap(({ node, text, quoted }) =>
    [...placeholdersIn(text), ...doubledIn(text), ...hiddenIn(text), ...openPointsIn(text)]
      .filter(({ start, end }) => !quoted(start, end))
      .sort((left, right) => left.start - right.start)
      .flatMap(({ start, end, message, group }: Leftover) => {
        const finding = reportPlace({
          ruleId: UNFINISHED_RULE_ID,
          category: UNFINISHED_CATEGORY,
          node,
          start,
          end,
          message,
          classification: "possible_inconsistency",
          correctionReason: REASON,
          group: group ?? text.slice(start, end).toLowerCase(),
        });
        return finding === null ? [] : [finding];
      }),
  );
}
