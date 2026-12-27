/** SB-5: a statement, and its direct denial elsewhere. */
import type { ArgumentFinding } from "../contracts/argument";
import { compare, type Comparison } from "./ask";
import { findingKey, MOST_FOLLOWED, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { oneOf, overlap, remember } from "./related";
import { isAssumption, isPartyAccount, partyOf, placeOf, type ReportSentence } from "./sentences";

export const DENIES =
  /\b(?:not|no|never|none|neither|nor|without|nobody|nothing|cannot|failed to|fails to|refused to|absence of|lack of|free (?:of|from)|un(?!der|it|til|ion|iv|less)\w{3,})\b|n[’']t\b/i;

/** Party accounts are compared only with the same party's. */
export const holderOf = (sentence: ReportSentence): string =>
  isPartyAccount(sentence) ? partyOf(sentence) : "";

/** Statements that could conflict: nothing asked, assumed or supposed. */
export function mayConflict(
  { sentences }: ArgumentInput,
  questions: readonly ReportSentence[],
): ReportSentence[] {
  const asked = new Set(questions);
  return sentences.filter(
    (sentence) =>
      !asked.has(sentence) && !isAssumption(sentence) && !/\b(?:if|whether)\b/i.test(sentence.text),
  );
}

export function planDenials(
  input: ArgumentInput,
  questions: readonly ReportSentence[],
): ArgumentCheckPlan {
  const usable = mayConflict(input, questions);
  const denies = remember(({ text }) => DENIES.test(text));
  const holder = remember(holderOf);
  const comparable = oneOf(usable);
  // Those with a word that denies come first, because the number asked about is limited.
  const ordered = [...usable].sort(
    (a, b) => Number(denies(b)) - Number(denies(a)) || a.order - b.order,
  );
  const pairs: { denial: ReportSentence; denied: Comparison }[] = [];
  let looked = 0;
  for (const denial of ordered) {
    if (pairs.length === MOST_FOLLOWED) break;
    looked += 1;
    const worded = denies(denial);
    // "Shut" denies "open" with no word that denies, so likeness alone puts those forward.
    const options = input.related(
      denial,
      (other) =>
        comparable(other) &&
        !denies(other) &&
        (worded || other.order < denial.order) &&
        other.text !== denial.text &&
        overlap(denial, other) >= 0.5 &&
        holder(other) === holder(denial),
      { limit: 8, atLeast: worded ? 1 : 2 },
    );
    if (options.length > 0) {
      const denied = compare(`denies-${denial.id}`, "denies", denial.text, options);
      pairs.push({ denial, denied });
    }
  }
  return {
    skipped: ordered.length - looked,
    tasks: pairs.flatMap(({ denied }) => denied.tasks),
    read: (given) =>
      pairs.flatMap(({ denial, denied }): ArgumentFinding[] => {
        const [other] = denied.matches(given) ?? [];
        if (other === undefined) return [];
        const [first, second] = [denial, other].sort((a, b) => a.order - b.order) as [
          ReportSentence,
          ReportSentence,
        ];
        return [
          {
            key: findingKey("denial", first.text, second.text),
            check: "denial",
            priority: "high",
            headline: "One place says it, another denies it",
            summary: "These two statements do not seem able to be right together.",
            whyItMatters: "The reader cannot tell which you rely on.",
            places: [placeOf(first), placeOf(second)],
          },
        ];
      }),
  };
}
