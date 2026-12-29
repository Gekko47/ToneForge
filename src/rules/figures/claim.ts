/**
 * One claim, one valuation, one base date and one currency (SB-20).
 *
 * What a party claims and what the expert assesses are different figures by design, so
 * each is compared only with itself. A party may claim several heads, one to a section, so
 * theirs is compared inside a section, and by a summary only where the body gives one.
 */
import type { ReadableText } from "../reportPlace";
import { figuresIn, sameFigure, type Figure } from "../integrity/notes/figures";
import { sentencesOf } from "../integrity/notes/sentence";
import type { FigureDifference } from "./types";

export interface ClaimDifference extends FigureDifference {
  readonly entry: ReadableText;
}

const WHOLE_CLAIM = String.raw`(?:the claim|this claim|it|the loss|the whole claim|the total claim|the account|damages)`;
const TO_FIGURE = String.raw`(?:\s+(?:at|as|to be|is|was|of|in the sum of|in total at))?\s+(?:about\s+|a total of\s+)?$`;
const MY_VALUE = new RegExp(
  String.raw`(?:\bI(?:\s+(?:therefore|now|accordingly))?\s+(?:value|assess|quantify|calculate)\s+${WHOLE_CLAIM}|\bmy\s+(?:total\s+|overall\s+)?(?:valuation|assessment)\s+(?:of\s+${WHOLE_CLAIM}\s+)?(?:is|was)(?:\s+therefore)?)${TO_FIGURE}`,
  "iu",
);
const THEIR_VALUE = new RegExp(
  String.raw`\b(the\s+(?:Claimant|Defendant|Respondent|Contractor|Employer|Authority|Sub-?contractor)|\p{Lu}\p{L}+)\s+(?:puts|values|claims|assesses)(?:\s+${WHOLE_CLAIM})?${TO_FIGURE}`,
  "u",
);
/** One head of claim, an earlier figure or another case is not the whole claim restated. */
const ANOTHER =
  /\b(?:if|alternative\w*|earlier|previous\w*|original\w*|revised|instead|without|excluding|before|after|would|head|interest|subject to|on that basis|scenario|report of)\b/iu;

const SUMMARY = /\b(?:summary|conclusions?|overview)\b/iu;

/** "£900 for paint": what the amount is for. */
const FOR = /^\s+for\s+(?:the\s+)?([\p{L}\p{N}][\p{L}\p{N} -]*?)(?=\s*(?:[.,;:]|\band\b|$))/iu;
const ADDED = /\b(?:including|inclusive of|with|plus)\s+(?:VAT|interest|tax)\b/iu;

interface Stated {
  readonly who: string;
  /** What it is for, and whether tax or interest is in it: unlike amounts are not compared. */
  readonly of: string;
  readonly figure: Figure;
  readonly entry: ReadableText;
  /** The heading the sentence stands under. */
  readonly section: string;
}

function statedValues(entries: readonly ReadableText[]): Stated[] {
  const stated: Stated[] = [];
  let section = "";
  entries.forEach((entry) => {
    const { text, node } = entry;
    if (node.type === "heading") section = text.trim().toLowerCase();
    if (!/[£$€]|\b[A-Z]{3}\s?\d/u.test(text)) return;
    const figures = figuresIn(text).filter(({ unit }) => /^[A-Z]{3}$/u.test(unit));
    sentencesOf(text).forEach((sentence) => {
      if (ANOTHER.test(text.slice(sentence.start, sentence.end))) return;
      figures.forEach((figure) => {
        if (figure.start < sentence.start || figure.end > sentence.end) return;
        const before = text.slice(sentence.start, figure.start);
        const theirs = THEIR_VALUE.exec(before)?.[1]?.toLowerCase();
        const who = MY_VALUE.test(before) ? "I" : theirs;
        if (who === undefined || entry.quoted(figure.start, figure.end)) return;
        const whole = text.slice(sentence.start, sentence.end);
        const thing = FOR.exec(text.slice(figure.end, sentence.end))?.[1]?.toLowerCase() ?? "";
        stated.push({ who, of: `${thing}|${ADDED.test(whole)}`, figure, entry, section });
      });
    });
  });
  return stated;
}

/** The figure this one restates, where there is one it can safely be held against. */
function restates(value: Stated, all: readonly Stated[], at: number): Figure | undefined {
  const alike = (other: Stated): boolean => other.who === value.who && other.of === value.of;
  const mine = all.filter(alike);
  const earlier = all.slice(0, at).filter(alike);
  if (value.who === "I") return earlier[0]?.figure;
  if (!SUMMARY.test(value.section)) {
    return earlier.find(({ section }) => section === value.section)?.figure;
  }
  const body = mine.filter(({ section }) => !SUMMARY.test(section));
  const [one] = body;
  if (one === undefined) return earlier[0]?.figure;
  return body.every(({ figure }) => sameFigure(figure, one.figure)) ? one.figure : undefined;
}

function claimValues(entries: readonly ReadableText[]): ClaimDifference[] {
  const all = statedValues(entries);
  return all.flatMap((value, at): ClaimDifference[] => {
    const { who, figure, entry } = value;
    const known = restates(value, all, at);
    if (known === undefined || sameFigure(known, figure)) return [];
    const whose = who === "I" ? "Your valuation" : "The amount claimed";
    const message = `${whose} is given as ${figure.raw} here and ${known.raw} elsewhere.`;
    const range = { start: figure.start, end: figure.end };
    return [{ kind: "claim", question: "twice", entry, ...range, message }];
  });
}

const MONTH =
  "(?:January|February|March|April|May|June|July|August|September|October|November|December)";
const QUARTER = "(?:[1-4]Q|Q[1-4]|the (?:first|second|third|fourth) quarter of)";
const PERIOD = `((?:\\d{1,2}\\s+)?(?:${MONTH}|${QUARTER})\\s*\\d{4})`;
const PRICES = new RegExp(
  `\\bat\\s+${PERIOD}\\s+(?:prices|price levels?|rates|cost levels?)\\b|\\bbase date\\s+(?:is|was|of)\\s+${PERIOD}|\\b(?:prices|price levels?)\\s+(?:are\\s+)?(?:at|as at|current at)\\s+${PERIOD}`,
  "giu",
);
const ADJUSTED =
  /\b(?:adjust\w*|index\w*|uplift\w*|inflat\w*|updat\w*|convert\w*|bring|brought|from .{0,40} to|instead of|rather than|claimant|defendant|respondent|(?:his|her|their) (?:report|valuation))\b/iu;

function baseDates(entries: readonly ReadableText[]): ClaimDifference[] {
  let first: string | null = null;
  return entries.flatMap((entry) =>
    sentencesOf(entry.text).flatMap((sentence) => {
      const text = entry.text.slice(sentence.start, sentence.end);
      const found: ClaimDifference[] = [];
      for (const match of text.matchAll(PRICES)) {
        const period = match[1] ?? match[2] ?? match[3] ?? "";
        const start = sentence.start + match.index;
        const end = start + match[0].length;
        if (ADJUSTED.test(text) || entry.quoted(start, end)) continue;
        // "31 March 2020" and "March 2020" are one month.
        const month = period.replace(/^\d{1,2}\s+(?=\p{L})/u, "").toLowerCase();
        if (first === null) first = month;
        else if (month !== first) {
          const other = first.replace(/^\p{L}/u, (letter) => letter.toUpperCase());
          const message = `Prices are at ${period} here and at ${other} elsewhere.`;
          found.push({ kind: "claim", question: "twice", entry, start, end, message });
        }
      }
      return found;
    }),
  );
}

const STATED_CURRENCY =
  /\b(?:all|the)\s+(?:sums|amounts|figures|values)\b[^.]{0,60}\bin\s+(pounds(?: sterling)?|sterling|GBP|US dollars|USD|euros?|EUR)\b/iu;
const CODES: readonly (readonly [RegExp, string])[] = [
  [/^(?:pounds|sterling|gbp)/iu, "GBP"],
  [/^(?:us dollars|usd)/iu, "USD"],
  [/^eur/iu, "EUR"],
];
const CONVERTED = /\b(?:convert\w*|exchange|equivalent|equal to|rate of|i\.e\.)\b/iu;

/** Only where the report says that every sum is in one currency. */
function currencies(entries: readonly ReadableText[]): ClaimDifference[] {
  const stated = entries.map(({ text }) => STATED_CURRENCY.exec(text)?.[1]).find(Boolean);
  if (stated === undefined) return [];
  const code = CODES.find(([pattern]) => pattern.test(stated))?.[1];
  const seen = new Set<string>();
  return entries.flatMap((entry) => {
    if (CONVERTED.test(entry.text)) return [];
    return figuresIn(entry.text).flatMap((figure): ClaimDifference[] => {
      const { start, end, unit, raw } = figure;
      if (!/^[A-Z]{3}$/u.test(unit) || unit === code || seen.has(unit)) return [];
      if (entry.quoted(start, end)) return [];
      seen.add(unit);
      const message = `${raw} is in another currency; the report says its sums are in ${stated}.`;
      return [{ kind: "claim", entry, start, end, message }];
    });
  });
}

export const checkClaim = (entries: readonly ReadableText[]): ClaimDifference[] => [
  ...claimValues(entries),
  ...baseDates(entries),
  ...currencies(entries),
];
