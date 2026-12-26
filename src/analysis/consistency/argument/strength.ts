/** SB-17: one opinion, held more firmly in one section than in another. */
import type { ArgumentFinding } from "../contracts/argument";
import { compare } from "./ask";
import { findingKey, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { oneOf, remember } from "./related";
import { isAssumption, isClosing, isPartyAccount, placeOf, type ReportSentence } from "./sentences";

const POSSIBLE =
  /\b(?:possibl[ey]|possibility|perhaps|maybe|chance|tentative(?:ly)?|might|may(?!\s+\d)|could (?:have|be)|one explanation|(?:not|less than) (?:certain|sure)|points? (?:to|towards)|conceivabl[ey]|cannot (?:be )?(?:ruled? out|excluded?)|appears? to|seems? to|suggests? that|some (?:evidence|indication|sign) (?:that|of))\b/i;
const LIKELY =
  /\b(?:(?<!un)likely|probabl[ey]|on (?:the|a) balance of probabilities|in all likelihood|on balance|more likely than not)\b/i;

/** 0 possible, 1 likely, 2 said with no doubt expressed. */
export function firmness(text: string): { level: 0 | 1 | 2; words?: string } {
  const possible = POSSIBLE.exec(text);
  if (possible !== null) return { level: 0, words: possible[0] };
  const likely = LIKELY.exec(text);
  return likely === null ? { level: 2 } : { level: 1, words: likely[0] };
}

const said = (text: string): string => {
  const { words } = firmness(text);
  return words === undefined ? "stated without doubt" : `“${words.toLowerCase()}”`;
};

export function planStrength(
  input: ArgumentInput,
  questions: readonly ReportSentence[],
): ArgumentCheckPlan {
  const asked = new Set(questions);
  const usable = input.sentences.filter(
    (sentence) =>
      !asked.has(sentence) &&
      !isPartyAccount(sentence) &&
      !isAssumption(sentence) &&
      !/\bif\b/i.test(sentence.text),
  );
  const level = remember(({ text }) => firmness(text).level);
  const comparable = oneOf(usable);
  const pairs = usable.filter(isClosing).map((closing) => {
    const near = (worded: boolean): ReportSentence[] =>
      input.related(
        closing,
        (other) =>
          comparable(other) &&
          other.sectionId !== closing.sectionId &&
          (!isClosing(other) || other.order < closing.order) &&
          // Firm by its words, it may still show doubt in some other way.
          (level(other) === level(closing) ? !worded && level(closing) === 2 : worded),
        { limit: 8 },
      );
    return {
      closing,
      same: compare(`same-${closing.id}`, "same", closing.text, near(true)),
      doubted: compare(`doubt-${closing.id}`, "lessSure", closing.text, near(false)),
    };
  });
  return {
    tasks: pairs.flatMap(({ same, doubted }) => [...same.tasks, ...doubted.tasks]),
    read: (given) =>
      pairs.flatMap(({ closing, same, doubted }): ArgumentFinding[] => {
        const [worded] = same.matches(given) ?? [];
        const other = worded ?? doubted.matches(given)?.[0];
        if (other === undefined) return [];
        const firmer =
          worded === undefined || firmness(closing.text).level > firmness(other.text).level;
        return [
          {
            key: findingKey("strength", closing.text, other.text),
            check: "strength",
            priority: firmer ? "high" : "medium",
            headline:
              worded === undefined
                ? "One opinion, stated here with less doubt"
                : `One opinion: ${said(other.text)}, then ${said(closing.text)}`,
            summary: `“${closing.section}” holds this opinion ${firmer ? "more" : "less"} firmly than “${other.section}”.`,
            whyItMatters: "A limit on an opinion must be carried wherever the opinion is given.",
            places: [placeOf(closing), placeOf(other)],
          },
        ];
      }),
  };
}
