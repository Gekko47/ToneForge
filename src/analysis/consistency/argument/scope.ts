/** SB-7: an opinion on something the report leaves out, and a scenario set out and then dropped. */
import type { ArgumentFinding } from "../contracts/argument";
import { compare } from "./ask";
import { findingKey, mostFollowed, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { holderOf } from "./denial";
import { unquoted } from "./reading";
import { oneOf } from "./related";
import {
  isAssumption,
  isOwnOpinion,
  isPartyAccount,
  placeOf,
  type ReportSentence,
} from "./sentences";

const DEAL_WITH =
  "(?:(?:consider|address|examin|assess|review|cover|deal|dealt|investigat|comment|extend|concern|includ|look|report)\\w*|(?:decid|determin|resolv)\\w*(?! which\\b)|rul(?:e|ed|ing) on)";
/** The author says what the report does not cover. */
const LEFT_OUT = new RegExp(
  [
    String.raw`\bI (?:have|was|am|do|did|can) ?not (?:been |be )?(?:(?:asked|instructed|able|required) to )?${DEAL_WITH}\b(?! (?:that|it|there)\b)`,
    String.raw`\b(?:this|my) (?:report|review|analysis|opinion) (?:does|do|is|has|will) not (?:been )?${DEAL_WITH}\b`,
    String.raw`\b(?:outside|beyond) (?:the scope of )?(?:my|this|the) (?:instructions?|report|expertise|scope|review)\b`,
    String.raw`\bI (?:express|offer|give|have formed) no (?:opinion|view)\b`,
    String.raw`\b(?:is|are) (?:(?:a )?matters? )?for the (?:court|tribunal)\b`,
    String.raw`\b(?:(?:this|my) (?:report|instructions?|scope)) (?:does|do) not extend to\b`,
    String.raw`\bit is not for me to\b`,
    String.raw`\b(?:this|my) (?:report|review|analysis|opinion) (?:is (?:limited|confined|restricted) to|excludes)\b`,
  ].join("|"),
  "i",
);

const ID = String.raw`(?:[A-H]|\d{1,2})`;
const NAMED = new RegExp(
  String.raw`\b(Scenario|Option|Alternative)s? (${ID}(?:(?:, | and | or |, and )${ID})*)\b`,
  "g",
);

/** "Scenarios A, B and C" names three. */
export const scenariosIn = (text: string): string[] =>
  [...text.matchAll(NAMED)].flatMap(([, kind = "", ids = ""]) =>
    ids.split(/, and |, | and | or /).map((id) => `${kind} ${id}`),
  );

/** Named once and never taken up, while every other of its kind is. */
function droppedScenarios(sentences: readonly ReportSentence[]): ArgumentFinding[] {
  const named = new Map<string, ReportSentence[]>();
  const headed = new Set(sentences.flatMap(({ section }) => scenariosIn(section)));
  sentences.forEach((sentence) =>
    new Set(scenariosIn(sentence.text)).forEach((name) =>
      named.set(name, [...(named.get(name) ?? []), sentence]),
    ),
  );
  return [...named].flatMap(([name, [first, again]]): ArgumentFinding[] => {
    if (first === undefined || again !== undefined || headed.has(name)) return [];
    const kind = name.split(" ")[0] ?? "";
    const others = [...named].filter(([other]) => other !== name && other.startsWith(`${kind} `));
    if (others.length === 0 || others.some(([, places]) => places.length < 2)) return [];
    return [
      {
        key: findingKey("scenarioDropped", name, first.text),
        check: "scenarioDropped",
        priority: "medium",
        headline: `${name} is named once and not taken up again`,
        summary: `${others.map(([other]) => other).join(", ")} ${others.length === 1 ? "is" : "are"} followed through.`,
        whyItMatters: "The reader will look for the result of each one.",
        places: [placeOf(first)],
      },
    ];
  });
}

const NEGLIGENT =
  /\b(?:was|were|is|are|been) (?:\w+ly )?negligent\b|\bacted negligently\b|\b(?:and was|failed to take reasonable care)\b.*\bnegligen/i;
const IN_BREACH =
  /\bin breach of\b|\b(?:has|had|have) breached\b|\bbreached (?:its|their|his|her|the|a|an) (?:[\w-]+ )?(?:duty|contract|obligation|term|warranty|covenant|lease)/i;
const LIABLE =
  /\b(?:is|are|was|were) liable (?:for\b|to (?:pay|reimburse|compensate|indemnify)\b|to the (?:claimant|defendant|employer|client|contractor|owner|tenant|landlord)\b)/i;

/** A legal topic as a scope sentence names it, and as a conclusion on it reads. */
const LEGAL_TOPICS: readonly (readonly [RegExp, ...RegExp[]])[] = [
  [/\bnegligen(?:ce|t)\b/i, NEGLIGENT],
  [/\bbreach(?:es|ed)?\b(?! (?:in|to)\b)/i, IN_BREACH],
  [/\bliab(?:le|ility)\b/i, LIABLE],
  [/\bentitle(?:d|ment)\b/i, /\b(?:is|are|was|were) (?:not )?entitled to\b/i],
  // Who was at fault in law covers each way of being so.
  [/\bat fault\b|\bfault in law\b/i, NEGLIGENT, IN_BREACH, LIABLE],
];
/** Words that keep a sentence from concluding anything. */
const NOT_CONCLUDED =
  /\b(?:whether|if)\b|\b(?:may|might|could) (?:find|hold|decide|conclude)\b|\b(?:considers|believes|thinks|contends) that\b|\bnot a finding\b|\bno (?:finding|opinion|view)\b|\bnot (?:to be )?(?:read|taken|treated) as\b/i;

/** The author's own sentences that decide a legal point their scope leaves out. */
function concluded(limit: ReportSentence, own: readonly ReportSentence[]): ReportSentence[] {
  const topics = LEGAL_TOPICS.filter(([named]) => named.test(limit.text));
  return own.filter((sentence) => {
    const text = unquoted(sentence.text);
    return (
      !NOT_CONCLUDED.test(text) &&
      topics.some(([, ...reads]) => reads.some((read) => read.test(text)))
    );
  });
}

export function planScope(
  input: ArgumentInput,
  questions: readonly ReportSentence[],
): ArgumentCheckPlan {
  const asked = oneOf(questions);
  const limits = input.sentences.filter(
    (sentence) => !asked(sentence) && !isPartyAccount(sentence) && LEFT_OUT.test(sentence.text),
  );
  const limited = oneOf(limits);
  const followed = limits.slice(0, mostFollowed(input));
  const own = input.sentences.filter(
    (sentence) =>
      !asked(sentence) &&
      !limited(sentence) &&
      !isPartyAccount(sentence) &&
      !isAssumption(sentence) &&
      holderOf(sentence) === "",
  );
  const decided = followed.map((limit) => ({ limit, places: concluded(limit, own) }));
  const settled = decided.filter(({ places }) => places.length > 0);
  const legal = [...new Set(settled.flatMap(({ places }) => places))].sort(
    (a, b) => a.order - b.order,
  );
  const listed = oneOf(legal);
  const opinions = oneOf(
    input.sentences.filter(
      (sentence) => !limited(sentence) && !listed(sentence) && isOwnOpinion(sentence),
    ),
  );
  const rows = decided
    .filter(({ places }) => places.length === 0)
    .map(({ limit }) => ({
      limit,
      beyond: compare(
        `outside-${limit.id}`,
        "outside",
        limit.inContext,
        input.related(limit, opinions, { limit: 15 }),
      ),
    }));
  const onLaw: ArgumentFinding[] =
    settled.length === 0
      ? []
      : [
          {
            key: findingKey("outsideScope", ...settled.map(({ limit }) => limit.text), "law"),
            check: "outsideScope",
            priority: "medium",
            headline: "A legal conclusion the report says it does not decide",
            summary: "One passage says that the report does not decide this. Others do.",
            whyItMatters: "The reader must know what your opinion covers.",
            places: [
              ...legal.map((place) => placeOf(place)),
              ...settled.map(({ limit }) => placeOf(limit)),
            ],
          },
        ];
  return {
    skipped: limits.length - followed.length,
    tasks: rows.flatMap(({ beyond }) => beyond.tasks),
    read: (given) => {
      const reported = new Set<string>();
      const beyond = rows.flatMap(({ limit, beyond: held }): ArgumentFinding[] =>
        (held.matches(given) ?? []).flatMap((opinion) => {
          if (reported.has(opinion.id)) return [];
          reported.add(opinion.id);
          return [
            {
              key: findingKey("outsideScope", limit.text, opinion.text),
              check: "outsideScope",
              priority: "medium",
              headline: "An opinion on something the report leaves out",
              summary: "One passage says that the report does not deal with this. The other does.",
              whyItMatters: "The reader must know what your opinion covers.",
              places: [placeOf(opinion), placeOf(limit)],
            },
          ];
        }),
      );
      return [...onLaw, ...beyond, ...(input.complete ? droppedScenarios(input.sentences) : [])];
    },
  };
}
