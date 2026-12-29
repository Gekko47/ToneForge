/** SB-16: each assumption, where it is relied on, and any that changes or is left behind. */
import type { ArgumentFinding, ListedAssumption } from "../contracts/argument";
import { compare } from "./ask";
import { findingKey, mostFollowed, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { isRepeated, oneOf, overlap, remember } from "./related";
import {
  isAdvice,
  isAssumption,
  isInstructed,
  isPartyAccount,
  isScenarioPremise,
  placeOf,
  type ReportSentence,
} from "./sentences";
import { pairable } from "./settled";

/** "If X were done, it would …": a possibility set out, on which nothing need rest. */
const HYPOTHETICAL = /\bhypothetical\b|\bif\b[^.;]*\bwould\b|\bwould\b[^.;]*\bif\b/i;

const figures = (text: string): string => (text.match(/\d[\d,.]*/g) ?? []).join(" ");

export function planAssumptions(
  input: ArgumentInput,
  questions: readonly ReportSentence[],
): ArgumentCheckPlan<{ findings: ArgumentFinding[]; assumptions: ListedAssumption[] }> {
  const asked = new Set(questions);
  const listed: ReportSentence[] = [];
  let left = 0;
  input.sentences.forEach((sentence) => {
    if (asked.has(sentence) || !isAssumption(sentence) || isAdvice(sentence)) return;
    if (listed.length === mostFollowed(input)) {
      left += 1;
      return;
    }
    // Said again in the same words with the same figures, it is one assumption.
    const again = listed.some(
      (earlier) =>
        overlap(earlier, sentence) >= 0.8 && figures(earlier.text) === figures(sentence.text),
    );
    if (!again) listed.push(sentence);
  });
  const others = oneOf(
    input.sentences.filter(
      (sentence) =>
        !asked.has(sentence) && !isPartyAccount(sentence) && !isScenarioPremise(sentence),
    ),
  );
  const assumed = remember(isAssumption);
  const mayDiffer = pairable(input.sentences);
  const rows = listed.map((assumption) => ({
    assumption,
    relies: compare(
      `relies-${assumption.id}`,
      "relies",
      assumption.text,
      input.related(assumption, (sentence) => others(sentence) && !assumed(sentence), {
        limit: 30,
        atLeast: 0,
      }),
    ),
    changes: compare(
      `changes-${assumption.id}`,
      "changes",
      assumption.text,
      input.related(assumption, (sentence) => others(sentence) && mayDiffer(assumption, sentence), {
        limit: 15,
        atLeast: 0,
      }),
    ),
  }));
  return {
    skipped: left,
    tasks: rows.flatMap(({ relies, changes }) => [...relies.tasks, ...changes.tasks]),
    read: (given) => {
      const reported = new Set<string>();
      const findings = rows.flatMap(({ assumption, relies, changes }): ArgumentFinding[] => {
        const [other] = changes.matches(given) ?? [];
        if (other !== undefined) {
          const pair = [assumption.id, other.id].sort().join();
          if (reported.has(pair)) return [];
          reported.add(pair);
          return [
            {
              key: findingKey("assumptionChanged", assumption.text, other.text),
              check: "assumptionChanged",
              priority: "high",
              headline: "This assumption seems to change",
              summary: "The report takes a different position on the same matter elsewhere.",
              whyItMatters: "An opinion can rest on only one of them.",
              places: [placeOf(assumption), placeOf(other)],
            },
          ];
        }
        if (!input.complete || relies.matches(given)?.length !== 0) return [];
        if (HYPOTHETICAL.test(assumption.text) || isRepeated(assumption)) return [];
        return [
          {
            key: findingKey("assumptionDropped", assumption.text),
            check: "assumptionDropped",
            priority: "low",
            headline: "Nothing seems to rest on this assumption",
            summary: "No opinion or calculation was found that depends on it.",
            whyItMatters: "The reader needs to know which opinions change if it is wrong.",
            places: [placeOf(assumption)],
          },
        ];
      });
      return {
        findings,
        assumptions: rows.map(({ assumption, relies }) => {
          const uses = relies.matches(given);
          return {
            key: findingKey("assumption", assumption.text),
            place: placeOf(assumption),
            source: isInstructed(assumption) ? "instructed" : "own",
            reliedOn: (uses ?? []).map((sentence) => placeOf(sentence, true)),
            known: uses !== undefined && (uses.length > 0 || input.complete),
          };
        }),
      };
    },
  };
}
