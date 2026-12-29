/** SB-17: one opinion, held more firmly in one section than in another. */
import type { ArgumentFinding } from "../contracts/argument";
import { compare } from "./ask";
import { findingKey, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { isRepeated, oneOf, remember } from "./related";
import {
  isAdvice,
  isAssumption,
  isCell,
  isClosing,
  isOwnOpinion,
  isPartyAccount,
  placeOf,
  type ReportSentence,
} from "./sentences";

const POSSIBLE =
  /\b(?:possibl[ey]|possibility|perhaps|maybe|chance|tentative(?:ly)?|might|may(?!\s+(?:\d|(?:properly|legitimately|also|only)\b|be\s+(?:rounded|omitted|repeated|used)\b))|(?<!\b(?:from which|by which|how) (?:[\w-]+ ){0,3})could (?:have|be)|one explanation|(?:not|less than) (?:certain|sure)|points? (?:to|towards)|conceivabl[ey]|cannot (?:be )?(?:ruled? out|excluded?)|appears? to|seems? to|suggests? that|some (?:evidence|indication|sign) (?:that|of))\b/i;
const LIKELY =
  /\b(?:(?<!un)likely|probabl[ey]|on (?:the|a) balance of probabilities|in all likelihood|on balance|more likely than not)\b/i;

/** "Firmer for the first than for the second": the author is comparing their own certainty. */
const COMPARES_CERTAINTY =
  /\b(?:firmer|less firm) (?:for|about|on|in|as to)\b[^.;]{0,60}?\bthan\b|\b(?:more|less) (?:confident|certain|sure) (?:about|of|on|as to|that|in|for)\b/i;
/** "My analysis supports this conclusion.": it says what a method bears out, and no more. */
const ONLY_SUPPORTS =
  /^[^.;,:]*\b(?:analysis|method|approach|comparison)\b[^.;,:]{0,60}?\b(?:supports?|confirms?|corroborates?) (?:(?:this|that|my|the) (?:[\w-]+ )?(?:finding|conclusion|opinion|view|result)|this|that)\.$/i;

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

/** The author's own view. Where the reading says nothing of a sentence, it may be one. */
const holdsView = (sentence: ReportSentence): boolean =>
  sentence.claims.length === 0 || isOwnOpinion(sentence);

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
      !isRepeated(sentence) &&
      !isAdvice(sentence) &&
      !isCell(sentence) &&
      holdsView(sentence) &&
      !COMPARES_CERTAINTY.test(sentence.text) &&
      !ONLY_SUPPORTS.test(sentence.text) &&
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
        // One shared word is not one point.
        { limit: 8, atLeast: 2 },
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
            // Where only the model saw the doubt, it has not yet been right often enough.
            priority: worded === undefined ? "low" : firmer ? "high" : "medium",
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
