/** SB-7: an opinion on something the report leaves out, and a scenario set out and then dropped. */
import type { ArgumentFinding } from "../contracts/argument";
import { compare } from "./ask";
import { findingKey, mostFollowed, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { oneOf } from "./related";
import { isOwnOpinion, isPartyAccount, placeOf, type ReportSentence } from "./sentences";

const DEAL_WITH =
  "(?:consider|address|examin|assess|review|cover|deal|dealt|investigat|comment|extend|concern|includ|look|report)\\w*";
/** The author says what the report does not cover. */
const LEFT_OUT = new RegExp(
  [
    String.raw`\bI (?:have|was|am|do|did|can) ?not (?:been |be )?(?:(?:asked|instructed|able|required) to )?${DEAL_WITH}\b(?! (?:that|it|there)\b)`,
    String.raw`\b(?:this|my) (?:report|review|analysis|opinion) (?:does|do|is|has|will) not (?:been )?${DEAL_WITH}\b`,
    String.raw`\b(?:outside|beyond) (?:the scope of )?(?:my|this|the) (?:instructions?|report|expertise|scope|review)\b`,
    String.raw`\bI (?:express|offer|give|have formed) no (?:opinion|view)\b`,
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
const scenariosIn = (text: string): string[] =>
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

export function planScope(
  input: ArgumentInput,
  questions: readonly ReportSentence[],
): ArgumentCheckPlan {
  const asked = oneOf(questions);
  const limits = input.sentences.filter(
    (sentence) => !asked(sentence) && !isPartyAccount(sentence) && LEFT_OUT.test(sentence.text),
  );
  const limited = oneOf(limits);
  const opinions = oneOf(
    input.sentences.filter((sentence) => !limited(sentence) && isOwnOpinion(sentence)),
  );
  const followed = limits.slice(0, mostFollowed(input));
  const rows = followed.map((limit) => ({
    limit,
    beyond: compare(
      `outside-${limit.id}`,
      "outside",
      limit.inContext,
      input.related(limit, opinions, { limit: 15 }),
    ),
  }));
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
      return [...beyond, ...(input.complete ? droppedScenarios(input.sentences) : [])];
    },
  };
}
