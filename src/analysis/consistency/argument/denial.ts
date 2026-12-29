/** SB-5: a statement, and its direct denial elsewhere. */
import type { ArgumentFinding } from "../contracts/argument";
import { compare, type Comparison } from "./ask";
import { findingKey, mostFollowed, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { oneOf, overlap, remember } from "./related";
import {
  isAssumption,
  isCell,
  isPartyAccount,
  isScenarioPremise,
  partyOf,
  placeOf,
  type ReportSentence,
} from "./sentences";
import { pairable } from "./settled";

export const DENIES =
  /\b(?:not|no|never|none|neither|nor|without|nobody|nothing|cannot|failed to|fails to|refused to|absence of|lack of|free (?:of|from)|un(?!der|it|til|ion|iv|less)\w{3,})\b|n[’']t\b/i;

/** "The court concluded …", "the Supreme Court panel did not find …", "According to Hale …". */
const RULING =
  /\b((?:[A-Z][\w-]+ ){0,3}(?:[Cc]ourt|[Tt]ribunal|[Jj]udge|[Aa]rbitrators?|[Aa]djudicator|[Pp]anel)(?: of [A-Z]\w+)?)(?:,[^,]{1,60},)?(?: (?:has|had|have|also|then|further|did not|does not))* (?:find|found|finds|conclude[ds]?|note[ds]?|held|holds|rule[ds]?|consider(?:ed|s)?|decide[ds]?|determine[ds]?|reasoned|stated?|applied|appl(?:y|ies))\b/;
const NAMED_SOURCE =
  /\b[Aa]ccording to (?!Table|Figure|Appendix|Section|Paragraph|Clause|Article|Exhibit|Schedule|Annex|Drawing)([A-Z][a-z]\w+)/;

/** Whose statement it is, when not the expert's. Each is compared only with their own. */
export const holderOf = (sentence: ReportSentence): string => {
  if (isPartyAccount(sentence)) return partyOf(sentence);
  const said = RULING.exec(sentence.text) ?? NAMED_SOURCE.exec(sentence.text);
  const who = said?.[1]?.toLowerCase() ?? "";
  // "The court" in another section may well be another court.
  return /^(?:court|tribunal|judge|arbitrators?|adjudicator|panel)$/.test(who)
    ? `${who} ${sentence.sectionId}`
    : who;
};

/** "The agreed access date was 1 March": what was to happen, not what did. */
const PLANNED =
  /\b(?:planned|scheduled|programmed|intended|proposed|forecast|agreed) (?:[\w-]+ ){0,2}(?:dates?|times?|periods?|durations?|starts?|finish|completion|sequence|programme|amounts?|sums?|costs?)\b|\b(?:was|were) (?:planned|scheduled|programmed|intended|forecast|due) (?:to|for|on)\b/i;

/** "It should have been found at the service": what ought to have happened. */
const OUGHT = /\b(?:should|ought)(?: not)?(?: to)? have\b/i;

/** Statements of one kind by one person. Neither a plan nor a duty is denied by what happened. */
export const sameStanding = (): ((a: ReportSentence, b: ReportSentence) => boolean) => {
  const holder = remember(holderOf);
  const planned = remember(({ text }) => PLANNED.test(text));
  const ought = remember(({ text }) => OUGHT.test(text));
  return (a, b) => holder(a) === holder(b) && planned(a) === planned(b) && ought(a) === ought(b);
};

/** Statements that could conflict: nothing asked, assumed or supposed. */
export function mayConflict(
  { sentences }: ArgumentInput,
  questions: readonly ReportSentence[],
): ReportSentence[] {
  const asked = new Set(questions);
  return sentences.filter(
    (sentence) =>
      !asked.has(sentence) &&
      !isAssumption(sentence) &&
      !isScenarioPremise(sentence) &&
      !/\b(?:if|whether)\b/i.test(sentence.text),
  );
}

export function planDenials(
  input: ArgumentInput,
  questions: readonly ReportSentence[],
): ArgumentCheckPlan {
  const usable = mayConflict(input, questions).filter((sentence) => !isCell(sentence));
  const denies = remember(({ text }) => DENIES.test(text));
  const standing = sameStanding();
  const mayDiffer = pairable(input.sentences);
  const comparable = oneOf(usable);
  // Those with a word that denies come first, because the number asked about is limited.
  const ordered = [...usable].sort(
    (a, b) => Number(denies(b)) - Number(denies(a)) || a.order - b.order,
  );
  const pairs: { denial: ReportSentence; denied: Comparison }[] = [];
  let looked = 0;
  for (const denial of ordered) {
    if (pairs.length === mostFollowed(input)) break;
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
        standing(other, denial) &&
        mayDiffer(other, denial),
      { limit: 8, atLeast: worded ? 1 : 2 },
    );
    if (options.length > 0) {
      const denied = compare(`denies-${denial.id}`, "denies", denial.inContext, options);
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
