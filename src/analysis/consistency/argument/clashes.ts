/**
 * Two statements about one thing that cannot both be true, whatever they are about: who
 * held a role, what a term means, where something is, or what state it was in.
 *
 * Code pairs sentences that share words, and a model answers each pair. It needs no name
 * or label from the reading of the report, so it works on prose the other checks cannot
 * link. Only a decision model is asked, because the pairs are many (ADR-0199).
 */
import type { ArgumentFinding } from "../contracts/argument";
import { compare } from "./ask";
import { findingKey, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { mayConflict, sameStanding } from "./denial";
import { oneOf } from "./related";
import { isCell, placeOf, type ReportSentence } from "./sentences";
import { pairable } from "./settled";

/** Earlier sentences offered for each one. The likeliest come first. */
const MOST_OFFERED = 8;
/** Words the two must share. */
const LEAST_SHARED = 2;

export function planClashes(
  input: ArgumentInput,
  questions: readonly ReportSentence[],
): ArgumentCheckPlan {
  if (!input.asksFreely) return { tasks: [], read: () => [] };
  const usable = mayConflict(input, questions).filter((sentence) => !isCell(sentence));
  const comparable = oneOf(usable);
  const standing = sameStanding();
  const mayDiffer = pairable(input.sentences);
  const asked = usable.flatMap((later) => {
    const options = input.related(
      later,
      (earlier) =>
        comparable(earlier) &&
        earlier.order < later.order &&
        earlier.text !== later.text &&
        standing(earlier, later) &&
        mayDiffer(earlier, later),
      { limit: MOST_OFFERED, atLeast: LEAST_SHARED },
    );
    return options.length === 0
      ? []
      : [{ later, clash: compare(`clash-${later.id}`, "clashes", later.inContext, options) }];
  });
  return {
    tasks: asked.flatMap(({ clash }) => clash.tasks),
    read: (given) =>
      asked.flatMap(({ later, clash }): ArgumentFinding[] => {
        const [earlier] = clash.matches(given) ?? [];
        if (earlier === undefined) return [];
        return [
          {
            key: findingKey("denial", earlier.text, later.text),
            check: "denial",
            priority: "high",
            headline: "Two places say different things",
            summary: "These two statements do not seem able to be right together.",
            whyItMatters: "The reader cannot tell which you rely on.",
            places: [placeOf(earlier), placeOf(later)],
          },
        ];
      }),
  };
}
