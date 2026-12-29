/**
 * One cause given for all of a loss in one place, and the loss divided between causes, or
 * part of it put on somebody else, in another. Read from the words alone, so nothing is
 * asked.
 */
import type { ArgumentFinding } from "../contracts/argument";
import { findingKey, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { causesIn, givenElsewhere, lossIn, type Loss } from "./causes";
import { mayConflict } from "./denial";
import { unquoted } from "./reading";
import { remember } from "./related";
import { isPartyAccount, placeOf, type ReportSentence } from "./sentences";
import { pairable } from "./settled";

/** The one loss the sentence before speaks of, where this one, in its paragraph, names none. */
function lossBefore(
  sentence: ReportSentence,
  sentences: readonly ReportSentence[],
): Loss | undefined {
  // Sentences are numbered from 1, in order.
  const before = sentences[sentence.order - 2];
  if (before === undefined || before.paragraphId !== sentence.paragraphId) return undefined;
  const words = unquoted(before.text);
  const named = words.match(/\b(?:delay|damage|loss|cost|overrun|defect|critical path)/gi) ?? [];
  const losses = new Set(named.map((found) => lossIn(found)?.loss));
  return losses.size === 1 ? lossIn(words) : undefined;
}

export function planSoleCause(
  input: ArgumentInput,
  questions: readonly ReportSentence[],
): ArgumentCheckPlan {
  const usable = mayConflict(input, questions).filter((sentence) => !isPartyAccount(sentence));
  const mayDiffer = pairable(input.sentences);
  const causes = remember(({ text }) => causesIn(text));
  return {
    tasks: [],
    read: () =>
      usable.flatMap((sole): ArgumentFinding[] => {
        const whole = causes(sole);
        if (whole === undefined) return [];
        if (!(whole.all && whole.agents.length === 1) && whole.spared === undefined) return [];
        const split = usable.find((other) => {
          const given = other === sole ? undefined : causes(other);
          return (
            given !== undefined &&
            givenElsewhere(
              whole,
              given,
              other.text,
              given.loss ?? lossBefore(other, input.sentences),
            ) &&
            mayDiffer(sole, other)
          );
        });
        if (split === undefined) return [];
        const [first, second] = [sole, split].sort((a, b) => a.order - b.order) as [
          ReportSentence,
          ReportSentence,
        ];
        return [
          {
            key: findingKey("denial", first.text, second.text),
            check: "denial",
            readFrom: "words",
            priority: "high",
            headline: "Two places say different things",
            summary: "These two statements do not seem able to be right together.",
            whyItMatters: "The reader cannot tell which you rely on.",
            places: [placeOf(first), placeOf(second)],
          },
        ];
      }),
  };
}
