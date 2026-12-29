/** Which method of delay analysis the author says is theirs, and whether there are two. */
import type { ArgumentFinding } from "../contracts/argument";
import { findingKey } from "./check";
import { limitsIn, NEGATOR } from "./reading";
import { placeOf, type ReportSentence } from "./sentences";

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
  ["windows analysis", /\b(?:windows?[- ](?:analysis|approach|method)|time[- ]slices?)\b/i],
  ["longest path analysis", /\blongest[- ]path\b/i],
];
export const methodsIn = (text: string): string[] =>
  METHODS.flatMap(([name, pattern]) => (pattern.test(text) ? [name] : []));
export const I_USED =
  /\b(?:I (?:have )?(?:used|adopted|applied|chosen|carried out|undertaken)|(?:my|this) (?:method|approach|analysis|report) (?:is|was|uses|used)|(?:the|this) (?:[\w-]+ )?analysis (?:uses|follows|is based on)|method (?:I|used|adopted)|delays? (?:is|was|has been|have been) (?:assessed|analysed|measured))\b/i;

/** A method tried, turned down, checked against or somebody else's is not the one used. */
const NOT_THE_METHOD =
  /\b(?:cross-?check\w*|check(?:ing)?|sensitivity|reject\w*|consider\w*|alternative|previous(?:ly)?|earlier|could|would|claimant|defendant|respondent|other expert)\b/i;
/** Windows divide the time under any method, so naming them says nothing by itself. */
const DIVIDES_ANY = "windows analysis";

/** Where a method is named, the whole name becomes this mark, so the grammar can be read. */
const MARK = "§";
const NOUN = "(?: (?:analysis|method|approach|comparison|technique))?";
const USE =
  "(?:use[sd]?|appl(?:y|ies|ied)|adopt(?:s|ed)?|carr(?:y|ies|ied) out|perform(?:s|ed)?|prepared?|follow(?:s|ed)?|reli(?:es|ed) (?:up)?on|rely (?:up)?on)";
const A = String.raw`(?:(?:a|an|the|my|this) (?:[\w-]+ ){0,2}?)?${MARK}`;
/** Words between "my" and the method, none of which makes it somebody's work that is discussed. */
const OWN_WORDS = String.raw`(?:(?!(?:of|on|about|to|review|critique|comments?)\b)[\w-]+ ){0,4}?`;
const OF_WHAT = String.raw`(?: (?:of|for|in)(?: [^\s,.]+){1,6}?)?`;

/** The ways a sentence says that a method is the author's own. */
const MINE: readonly RegExp[] = [
  // "I have applied …", "I first used …"
  String.raw`\bI (?:have )?(?:(?:also|first|then|\w+ly) )?${USE} ${A}`,
  // "The comparison that I prepared"
  String.raw`${MARK}(?: that| which)? I (?:have )?${USE}\b`,
  // "My … shows"
  String.raw`\b[Mm]y ${OWN_WORDS}${MARK}${OF_WHAT} (?:shows|supports|gives|demonstrates|indicates|confirms)\b`,
  // "My approach was …", "The method I adopted is …"
  String.raw`\b(?:[Mm]y (?:method|approach)|[Tt]he (?:method|approach) I (?:have )?${USE}) (?:is|was) ${A}`,
  // "My conclusions rest on …", "I have reached this result by …"
  String.raw`\b(?:[Mm]y (?:results?|conclusions?|opinions?|findings?) (?:rests? on|(?:is|are) based on)|I (?:have )?reached (?:this|these|my) [\w-]+ (?:by|from|using)) ${A}`,
  // "The results of my …"
  String.raw`\b(?:results?|findings?|conclusions?) of my (?:[\w-]+ ){0,2}?${MARK}`,
].map((source) => new RegExp(source));

const named = (text: string): string =>
  METHODS.reduce(
    (rest, [, pattern]) => rest.replace(new RegExp(`(?:${pattern.source})${NOUN}`, "i"), MARK),
    text,
  );

/** "… to the roof": the thing this method was applied to. */
const APPLIED_TO = /§ (?:to|for) (?:the )?([\w-]+)/;

interface Own {
  readonly name: string;
  /** What it was applied to, and the part of the matter. */
  readonly object: string | undefined;
  readonly limits: string;
}

/** Each applied to its own thing: two analyses, not two names for one. */
const ofTwoThings = (a: Own, b: Own): boolean =>
  (a.object !== undefined && b.object !== undefined && a.object !== b.object) ||
  (a.limits !== "" && b.limits !== "" && a.limits !== b.limits);

function ownMethod({ text }: ReportSentence): Own | undefined {
  if (NOT_THE_METHOD.test(text) || NEGATOR.test(text)) return undefined;
  const [name, ...more] = methodsIn(text).filter((method) => method !== DIVIDES_ANY);
  if (name === undefined || more.length > 0) return undefined;
  const marked = named(text);
  if (!MINE.some((pattern) => pattern.test(marked))) return undefined;
  return {
    name,
    object: APPLIED_TO.exec(marked)?.[1]?.toLowerCase(),
    limits: limitsIn(text),
  };
}

const namedTwo = (name: string, other: string): string => `Two methods named: ${name} and ${other}`;

export function twoMethods(
  [name, stated]: readonly [string, ReportSentence],
  [found, other]: readonly [string, ReportSentence],
): ArgumentFinding {
  return {
    key: findingKey("method", stated.text, other.text),
    check: "method",
    priority: "medium",
    headline: namedTwo(name, found),
    summary: "The method described may not be the method used.",
    whyItMatters: "The reader must be able to follow and repeat your analysis.",
    places: [placeOf(stated), placeOf(other)],
  };
}

/** Different methods each called the author's own, one finding for each pair of them. */
export function statedMethods(sentences: readonly ReportSentence[]): ArgumentFinding[] {
  const first = new Map<string, Own & { sentence: ReportSentence }>();
  sentences.forEach((sentence) => {
    const own = ownMethod(sentence);
    if (own !== undefined && !first.has(own.name)) first.set(own.name, { ...own, sentence });
  });
  const found = [...first.values()];
  return found.flatMap((one, index) =>
    found
      .slice(index + 1)
      .filter((other) => !ofTwoThings(one, other))
      .map((other): ArgumentFinding => ({
        ...twoMethods([one.name, one.sentence], [other.name, other.sentence]),
        readFrom: "words",
      })),
  );
}

const DESCRIBED = /\b(?:is|was) (?:described as|said to be)\b/i;
const BUT_DOES = /\b(?:although|whereas|but|while)\b/i;
const FOLLOWED = /\b(?:uses?|used|follows?|followed)\b/i;

/** One sentence that says the method is called one thing, and that the working is another. */
export function describedOtherwise(sentences: readonly ReportSentence[]): ArgumentFinding[] {
  return sentences.flatMap((sentence): ArgumentFinding[] => {
    const described = DESCRIBED.exec(sentence.text);
    if (described === null) return [];
    const after = sentence.text.slice(described.index + described[0].length);
    const turn = BUT_DOES.exec(after);
    if (turn === null) return [];
    const done = after.slice(turn.index);
    if (!FOLLOWED.test(done)) return [];
    const [called, ...moreCalled] = methodsIn(after.slice(0, turn.index));
    const [used, ...moreUsed] = methodsIn(done);
    if (called === undefined || used === undefined || called === used) return [];
    if (moreCalled.length > 0 || moreUsed.length > 0) return [];
    return [
      {
        key: findingKey("method", sentence.text),
        check: "method",
        readFrom: "words",
        priority: "medium",
        headline: namedTwo(called, used),
        summary: "The method described may not be the method used.",
        whyItMatters: "The reader must be able to follow and repeat your analysis.",
        places: [placeOf(sentence)],
      },
    ];
  });
}
