/** SB-19: windows that add up, one programme for one analysis, one method. */
import type { ArgumentFinding } from "../contracts/argument";
import { compare } from "./ask";
import { findingKey, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { isClosing, isPartyAccount, placeOf, type ReportSentence } from "./sentences";

const LENGTH = String.raw`(\d+(?:\.\d+)?)[\s-]*(?:(?:calendar|working|critical)\s+)?(day|week|month)s?\b`;
const ORDINALS = "first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth";
const WINDOW = new RegExp(
  String.raw`\b(?:window\s+(?:no\.?\s*)?(\d+|[A-Z]\b)|(${ORDINALS})\s+window)\b[^.;]*?\b${LENGTH}`,
  "gi",
);
const TOTAL = new RegExp(
  String.raw`\b(?:total|overall|in all|all (?:the )?windows|altogether|cumulative|together|adds? up to|comes? to|sums? to)\b[^.;]*?\b${LENGTH}|\b${LENGTH}[^.;]{0,20}?\b(?:in total|in all|overall|altogether)\b`,
  "i",
);
/** A window that gains time, or overlaps another, is not simply added. */
const NOT_ADDED = /\b(?:recover|gain|mitigat|concurren|sav(?:ed|ing)|accelerat|reduc)/i;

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
    [...sentence.text.matchAll(WINDOW)].map(([, label, ordinal, length = "", unit = ""]) => ({
      name: nameOf(label, ordinal),
      length: Number(length),
      unit: unit.toLowerCase(),
      sentence,
    })),
  );
  const own = new Map<string, Window[]>();
  windows.forEach((window) => {
    const id = window.sentence.sectionId;
    own.set(id, [...(own.get(id) ?? []), window]);
  });
  const reported = new Set<ReportSentence>();
  return [...own].flatMap(([sectionId, found]) => {
    const names = new Set(found.map(({ name }) => name));
    const units = new Set(found.map(({ unit }) => unit));
    const [unit] = units;
    if (names.size < 2 || names.size !== found.length || units.size !== 1) return [];
    if (found.some(({ sentence }) => NOT_ADDED.test(sentence.text))) return [];
    const sum = found.reduce((all, { length }) => all + length, 0);
    return sentences.flatMap((sentence): ArgumentFinding[] => {
      const same = sentence.sectionId === sectionId;
      if (!same && !(isClosing(sentence) && own.size === 1)) return [];
      const total = TOTAL.exec(sentence.text);
      const totalUnit = (total?.[2] ?? total?.[4])?.toLowerCase();
      if (total === null || totalUnit !== unit || reported.has(sentence)) return [];
      if (NOT_ADDED.test(sentence.text) || !/\b(?:delay|window)/i.test(sentence.text)) return [];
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

const METHODS: readonly (readonly [string, RegExp])[] = [
  ["time impact analysis", /\btime[- ]impact\b/i],
  [
    "impacted as-planned",
    /\bimpacted[- ]as[- ]planned\b|\bimpacted\b[^.;]*\binto the (?:baseline |as-planned )?programme\b/i,
  ],
  [
    "collapsed as-built",
    /\bcollapsed[- ]as[- ]built\b|\bas[- ]built\b[^.;]*\bcollapsed\b|\bbut[- ]for (?:analysis|method)\b/i,
  ],
  [
    "as-planned against as-built",
    /(?<!impacted[- ])\b(?:as[- ])?planned\b[^.;]{0,30}\bas[- ]built\b/i,
  ],
  ["windows analysis", /\b(?:windows? analysis|time[- ]slices?)\b/i],
  ["longest path analysis", /\blongest[- ]path\b/i],
];
const methodsIn = (text: string): string[] =>
  METHODS.flatMap(([name, pattern]) => (pattern.test(text) ? [name] : []));
const I_USED =
  /\b(?:I (?:have )?(?:used|adopted|applied|chosen|carried out|undertaken)|(?:my|this) (?:method|approach|analysis|report) (?:is|was|uses|used)|method (?:I|used|adopted)|delays? (?:is|was|has been|have been) (?:assessed|analysed|measured))\b/i;

export function planDelay(input: ArgumentInput): ArgumentCheckPlan {
  const sentences = input.sentences.filter((sentence) => !isPartyAccount(sentence));
  const stated = sentences.find(({ text }) => I_USED.test(text) && methodsIn(text).length === 1);
  const [name] = stated === undefined ? [] : methodsIn(stated.text);
  const others = sentences.filter(({ text }) => {
    const named = methodsIn(text);
    return named.length > 0 && name !== undefined && !named.includes(name);
  });
  const method = compare("method", "method", stated?.text ?? "", others.slice(0, 15));
  return {
    tasks: method.tasks,
    read: (given) => {
      const [other] = method.matches(given) ?? [];
      const found = other === undefined ? undefined : methodsIn(other.text)[0];
      const twoMethods: ArgumentFinding[] =
        stated === undefined || other === undefined || name === undefined || found === undefined
          ? []
          : [
              {
                key: findingKey("method", stated.text, other.text),
                check: "method",
                priority: "medium",
                headline: `Two methods named: ${name} and ${found}`,
                summary: "The method described may not be the method used.",
                whyItMatters: "The reader must be able to follow and repeat your analysis.",
                places: [placeOf(stated), placeOf(other)],
              },
            ];
      return [...checkWindows(sentences), ...checkProgramme(sentences), ...twoMethods];
    },
  };
}
