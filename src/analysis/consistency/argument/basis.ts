/** SB-15: the facts and reasons behind each opinion, and any opinion with none found. */
import type { ArgumentFinding } from "../contracts/argument";
import { compare } from "./ask";
import { findingKey, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { isRepeated, oneOf, overlap } from "./related";
import {
  isAdvice,
  isBareFact,
  isClosing,
  isPlainlyOpinion,
  placeOf,
  type ReportSentence,
} from "./sentences";

const MOST_REASONS = 15;
/** Sentences on either side that usually hold the reason. */
const NEAR = 3;

/**
 * Words that give a reason. "Because" and "due to" are left to the AI: in "it failed
 * because it ran dry" they are the opinion, not its basis.
 */
const GIVES_A_REASON =
  /\w: \w|\b(?:based on|on the basis (?:of|that)|for (?:these|the following) reasons|given that|having (?:regard to|reviewed|inspected|considered)|(?:shown|demonstrated|evidenced|confirmed|recorded) (?:by|in)|(?:see|as) (?:figure|table|appendix|exhibit|paragraph)s? )/i;
const GIVES_THE_REASON = /^(?:This is because|The reasons? (?:is|are|for this)|My reasons? )/i;

/** What the report is and is not, which needs no reason: "my duty to the court overrides …". */
const ABOUT_THE_REPORT =
  /\b(?:must be kept separate|should not be added to|is an? (?:formatting|spelling) variant)\b|^(?:\[[^\]]{1,12}\]\s*)?All (?:figures|sums|amounts|values|dates|times|prices|rates)\b|\b(?:my (?:overriding |primary )?duty|my duties|scope of (?:this|my) (?:report|instructions)|reserve (?:my|the) (?:position|right|opinion)s?|does not (?:indicate|mean|imply|signify) (?:that I agree|my agreement))\b/i;

/** What the report does, and what its sources do or do not hold: "neither letter gives a date". */
const DESCRIBES =
  /^(?:\[[^\]]{1,12}\]\s*)?(?:(?:The|This|My) (?:report|section|appendix|schedule|table) (?:does not |do not )?(?:adopts?|describes?|identif(?:y|ies)|sets? out|lists?|refers?|presents?|records?|uses?|deals?|covers?)|(?:Neither|None of the|No|Each|Both|The) (?:source|document|record|letter|report|exhibit|programme|drawing)s? (?:does not |do not )?(?:identif(?:y|ies)|states?|records?|gives?|mentions?|describes?|refers?|says?))\b|\b(?:is|are) (?:described|set out|recorded|listed|presented|summari[sz]ed|dealt with|addressed) (?:in|at|by) (?:one|two|both|each|section|appendix|paragraph|table|figure|schedule|exhibit)\b/i;

/** The same opinion said twice needs its basis given once. */
const RESTATED = 0.75;
const restates = (a: ReportSentence, b: ReportSentence): boolean =>
  Math.min(a.roots.size, b.roots.size) >= 3 && overlap(a, b) >= RESTATED;

export function planBasis(
  input: ArgumentInput,
  questions: readonly ReportSentence[],
): ArgumentCheckPlan<{ findings: ArgumentFinding[]; opinions: number }> {
  const asked = new Set(questions);
  const { sentences } = input;
  const opinions = sentences.filter(
    (sentence) =>
      !asked.has(sentence) &&
      isPlainlyOpinion(sentence) &&
      !isRepeated(sentence) &&
      !isAdvice(sentence) &&
      !isBareFact(sentence) &&
      !ABOUT_THE_REPORT.test(sentence.text) &&
      !DESCRIBES.test(sentence.text),
  );
  const linked = new Set(
    sentences.flatMap(({ claims, id }) =>
      claims.some(({ links = [] }) =>
        links.some(({ type }) => type === "supported_by" || type === "derived_from"),
      )
        ? [id]
        : [],
    ),
  );
  const near = (opinion: ReportSentence): ReportSentence[] =>
    // Sentences are numbered from 1, in order.
    sentences
      .slice(Math.max(0, opinion.order - 1 - NEAR), opinion.order + NEAR)
      .filter((sentence) => sentence.sectionId === opinion.sectionId && sentence !== opinion);
  const hasReason = (opinion: ReportSentence): boolean =>
    linked.has(opinion.id) ||
    GIVES_A_REASON.test(opinion.text) ||
    near(opinion).some(
      ({ order, text }) => order === opinion.order + 1 && GIVES_THE_REASON.test(text),
    );

  const groups: ReportSentence[][] = [];
  opinions.forEach((opinion) => {
    const group = groups.find((members) => members.some((member) => restates(member, opinion)));
    if (group === undefined) groups.push([opinion]);
    else group.push(opinion);
  });
  const open = groups
    .filter((group) => !group.some(hasReason))
    .map((group) => {
      const [first] = group;
      const lead = group.find((member) => !isClosing(member)) ?? (first as ReportSentence);
      const inGroup = oneOf(group);
      const mayBeReason = (sentence: ReportSentence): boolean =>
        !inGroup(sentence) && !asked.has(sentence);
      const options = [
        ...new Set([
          ...near(lead).filter(mayBeReason),
          ...input.related(lead, mayBeReason, { limit: MOST_REASONS }),
        ]),
      ].slice(0, MOST_REASONS);
      return { lead, reasons: compare(`basis-${lead.id}`, "basis", lead.text, options) };
    });
  return {
    tasks: open.flatMap(({ reasons }) => reasons.tasks),
    read: (given) => ({
      opinions: groups.length,
      findings: open
        .filter(({ reasons }) => input.complete && reasons.matches(given)?.length === 0)
        .map(({ lead }) => ({
          key: findingKey("noBasis", lead.text),
          check: "noBasis",
          priority: "medium",
          headline: "No reason found for this opinion",
          summary: "No fact, document or reasoning was found in the report that this rests on.",
          whyItMatters: "The reader must be able to see how you reached each opinion.",
          places: [placeOf(lead)],
        })),
    }),
  };
}
