/** SB-19: windows that add up, one programme for one analysis, one method. */
import type { ArgumentFinding } from "../contracts/argument";
import { compare } from "./ask";
import { findingKey, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { describedOtherwise, I_USED, methodsIn, statedMethods, twoMethods } from "./methods";
import { isClosing, isPartyAccount, placeOf, type ReportSentence } from "./sentences";

const LENGTH = String.raw`(\d+(?:\.\d+)?)[\s-]*(?:(?:calendar|working|critical)\s+)?(day|week|month)s?\b`;
const ORDINALS = "first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth";
/** A window that lost nothing still counts, as nought. */
const NOTHING = String.raw`\b(no (?:time|delay|days?)|none|nil(?: delay)?)\b(?= *(?:$|[.;,]| at all\b| of delay\b| and\b))`;
const WINDOW = new RegExp(
  String.raw`\b(?:window\s+(?:no\.?\s*)?(\d+|[A-Z]\b)|(${ORDINALS})\s+window)\b[^.;]*?(?:\b${LENGTH}|${NOTHING})`,
  "gi",
);
/** How long the window itself is, which is not a delay. */
const OWN_LENGTH = /\b(?:lasts?|lasted|runs? for|ran for|covers?|covered)\b/i;
/** Working days and calendar days are not added together. */
const KIND_OF_DAY = /\b(working|calendar)[\s-]+(?:day|week)/gi;
const kindsOfDay = (sentences: readonly ReportSentence[]): number =>
  new Set(
    sentences.flatMap(({ text }) =>
      [...text.matchAll(KIND_OF_DAY)].map(([, kind = ""]) => kind.toLowerCase()),
    ),
  ).size;
/** A total somebody claims is not the report's sum of its windows. */
const CLAIMED = /\b(?:claim(?:s|ed)?|alleged)\b/i;
/** "9 days of delay notices" counts notices. */
const OF_SOMETHING_ELSE = /\bdays? of delay (?:notices?|claims?|records?|reports?|letters?)\b/i;
const LONG = /^\s*(?:long|in (?:length|duration))\b/i;
/** Every window a sentence names, whether or not it gives a length. */
const NAMES_WINDOW = new RegExp(
  String.raw`\b[Ww]indows?\s+(?:[Nn]o\.?\s*)?(\d+|[A-Z])\b|\b((?:${ORDINALS}|${ORDINALS.replace(/\b[a-z]/g, (first) => first.toUpperCase())}))\s+[Ww]indow\b`,
  "g",
);
const TOTAL = new RegExp(
  String.raw`\b(?:total|overall|in all|all (?:the )?windows|altogether|cumulative|together|adds? up to|comes? to|sums? to)\b[^.;]*?\b${LENGTH}|\b${LENGTH}[^.;]{0,20}?\b(?:in total|in all|overall|altogether)\b`,
  "i",
);
/** A window that gains time, or overlaps another, is not simply added. */
const NOT_ADDED = /\b(?:recover|gain|mitigat|concurren|sav(?:ed|ing)|accelerat|reduc|float)/i;

interface Window {
  readonly name: string;
  readonly length: number;
  readonly unit: string;
  readonly sentence: ReportSentence;
}

const nameOf = (label = "", ordinal = ""): string =>
  ordinal === ""
    ? label.toLowerCase()
    : String(ORDINALS.split("|").indexOf(ordinal.toLowerCase()) + 1);

function checkWindows(sentences: readonly ReportSentence[]): ArgumentFinding[] {
  const windows: Window[] = sentences.flatMap((sentence) =>
    [...sentence.text.matchAll(WINDOW)].flatMap((match): Window[] => {
      const [whole, label, ordinal, length = "0", unit = ""] = match;
      const rest = sentence.text.slice(match.index + whole.length);
      if (OWN_LENGTH.test(whole) || LONG.test(rest)) return [];
      return [
        {
          name: nameOf(label, ordinal),
          length: Number(length),
          unit: unit.toLowerCase(),
          sentence,
        },
      ];
    }),
  );
  const own = new Map<string, Window[]>();
  windows.forEach((window) => {
    const id = window.sentence.sectionId;
    own.set(id, [...(own.get(id) ?? []), window]);
  });
  const reported = new Set<ReportSentence>();
  return [...own].flatMap(([sectionId, found]) => {
    const names = new Set(found.map(({ name }) => name));
    const units = new Set(found.flatMap(({ unit }) => (unit === "" ? [] : [unit])));
    const [unit] = units;
    if (names.size < 2 || names.size !== found.length || units.size !== 1) return [];
    if (found.some(({ sentence }) => NOT_ADDED.test(sentence.text))) return [];
    // A window named with no length read may be part of the total.
    const unread = sentences.some(
      (sentence) =>
        sentence.sectionId === sectionId &&
        [...sentence.text.matchAll(NAMES_WINDOW)].some(
          ([, label, ordinal]) => !names.has(nameOf(label, ordinal)),
        ),
    );
    if (unread) return [];
    const sum = found.reduce((all, { length }) => all + length, 0);
    return sentences.flatMap((sentence): ArgumentFinding[] => {
      const same = sentence.sectionId === sectionId;
      if (!same && !(isClosing(sentence) && own.size === 1)) return [];
      const total = TOTAL.exec(sentence.text);
      const totalUnit = (total?.[2] ?? total?.[4])?.toLowerCase();
      if (total === null || totalUnit !== unit || reported.has(sentence)) return [];
      if (NOT_ADDED.test(sentence.text) || !/\b(?:delay|window)/i.test(sentence.text)) return [];
      if (CLAIMED.test(sentence.text) || OF_SOMETHING_ELSE.test(sentence.text)) return [];
      if (kindsOfDay([sentence, ...found.map((window) => window.sentence)]) > 1) return [];
      const given = Number(total[1] ?? total[3]);
      if (Math.abs(given - sum) < 0.05) return [];
      reported.add(sentence);
      const parts = [...new Set(found.map((window) => window.sentence))].filter(
        (part) => part !== sentence,
      );
      return [
        {
          key: findingKey("windows", sentence.text, String(sum)),
          check: "windows",
          priority: "high",
          headline: `The windows come to ${sum} ${unit}s, and the total given is ${given}`,
          summary: `${found.map(({ length }) => length).join(" + ")} = ${sum}.`,
          whyItMatters: "The total is a central figure of a delay opinion.",
          places: [placeOf(sentence), ...parts.map((part) => placeOf(part, true))],
        },
      ];
    });
  });
}

const MONTHS =
  "January|February|March|April|May|June|July|August|September|October|November|December";
const DATA_DATE = new RegExp(
  String.raw`\bdata date (?:\w+ ){1,3}(\d{1,2} (?:${MONTHS}) \d{4})`,
  "i",
);
const REVISION =
  /\bprogramme\b[^.;]{0,40}?\b(?:revision|rev\.?|version)\s*([A-Z]?\d+|[A-Z])\b|\b(?:revision|rev\.?|version)\s*([A-Z]?\d+|[A-Z])\b[^.;]{0,20}?\bprogramme\b/i;
const MY_ANALYSIS =
  /\b(?:my (?:delay )?analysis|I (?:have )?(?:used|adopted|relied on|based|worked|took|taken|measured)|(?:the|this) analysis (?:uses|used|is|was|has|rests)|(?:delays?|events?) (?:is|are|was|were|has been|have been) measured|programme I)\b/i;

function checkProgramme(sentences: readonly ReportSentence[]): ArgumentFinding[] {
  const used = sentences.filter(
    ({ text }) =>
      MY_ANALYSIS.test(text) && !/\bwindows?\b|\beach (?:update|month|programme)\b/i.test(text),
  );
  return [
    { pattern: DATA_DATE, thing: "data date" },
    { pattern: REVISION, thing: "programme revision" },
  ].flatMap(({ pattern, thing }): ArgumentFinding[] => {
    const named = used.flatMap((sentence) => {
      const match = pattern.exec(sentence.text);
      const value = match?.[1] ?? match?.[2];
      return value === undefined ? [] : [{ value, sentence }];
    });
    const [first] = named;
    const other = named.find(({ value }) => value.toLowerCase() !== first?.value.toLowerCase());
    if (first === undefined || other === undefined) return [];
    return [
      {
        key: findingKey("programme", first.sentence.text, other.sentence.text),
        check: "programme",
        priority: "medium",
        headline: `Two ${thing}s for the analysis: ${first.value} and ${other.value}`,
        summary: "If these are two analyses, the report could say so.",
        whyItMatters: "A delay is measured against one programme at one date.",
        places: [placeOf(first.sentence), placeOf(other.sentence)],
      },
    ];
  });
}

export function planDelay(input: ArgumentInput): ArgumentCheckPlan {
  const sentences = input.sentences.filter((sentence) => !isPartyAccount(sentence));
  const stated = sentences.find(({ text }) => I_USED.test(text) && methodsIn(text).length === 1);
  const [name] = stated === undefined ? [] : methodsIn(stated.text);
  const others = sentences.filter(({ text }) => {
    const named = methodsIn(text);
    return named.length > 0 && name !== undefined && !named.includes(name);
  });
  // The model is asked only when the words do not settle it.
  const worded = statedMethods(sentences);
  const method = compare(
    "method",
    "method",
    stated?.text ?? "",
    worded.length > 0 ? [] : others.slice(0, 15),
  );
  return {
    tasks: method.tasks,
    read: (given) => {
      const [other] = method.matches(given) ?? [];
      const found = other === undefined ? undefined : methodsIn(other.text)[0];
      const judged =
        stated === undefined || other === undefined || name === undefined || found === undefined
          ? []
          : [twoMethods([name, stated], [found, other])];
      return [
        ...checkWindows(sentences),
        ...checkProgramme(sentences),
        ...worded,
        ...judged,
        ...describedOtherwise(sentences).filter(
          ({ headline }) => !worded.some((said) => said.headline === headline),
        ),
      ];
    },
  };
}
