/**
 * How the report's questions, opinions, reasons and assumptions fit together (ADR-0189).
 *
 * Code picks the sentences worth comparing and reads the answers. The AI only says which
 * of the sentences it is shown stand in one named relation. It writes none of the wording.
 */
import type { ArgumentFinding, ArgumentReport } from "../contracts/argument";
import type { ExpertReportClaim } from "../contracts/claim";
import type { NoteWithSentence } from "../contracts/request";
import type { ExtractionBatch } from "../extraction/batch";
import { askRelations, type AskOptions } from "./ask";
import { planAssumptions } from "./assumptions";
import { planBasis } from "./basis";
import { planClashes } from "./clashes";
import { onceEach, type ArgumentInput } from "./check";
import { planDelay } from "./delay";
import { planDenials } from "./denial";
import { planDocumentStatus } from "./documentStatus";
import { planGenerality } from "./generality";
import { planNoteMeanings } from "./noteMeanings";
import { planQuestions, questionsIn } from "./questions";
import { relatedIn } from "./related";
import { planScope } from "./scope";
import { reportSentences } from "./sentences";
import { planSoleCause } from "./soleCause";
import { planStatedValues, type ValuePair } from "./statedValues";
import { planStrength } from "./strength";
import { planVersions } from "./versions";

export interface ArgumentReviewInput {
  readonly batches: readonly ExtractionBatch[];
  readonly claims: readonly ExpertReportClaim[];
  readonly questions: readonly { readonly start: number; readonly end: number }[];
  readonly notes: readonly NoteWithSentence[];
  readonly complete: boolean;
}

export interface ArgumentReview {
  readonly report: ArgumentReport;
  /** Different values given for one thing. The engine makes findings of them. */
  readonly values: readonly ValuePair[];
  /** The model that made the comparisons. */
  readonly answeredBy: string;
  readonly unanswered: number;
  readonly skipped: number;
}

export async function reviewArgument(
  { batches, claims, questions: given, notes, complete }: ArgumentReviewInput,
  options: AskOptions,
): Promise<ArgumentReview> {
  const sentences = reportSentences(batches, claims);
  const input: ArgumentInput = {
    sentences,
    related: relatedIn(sentences),
    questions: given,
    notes,
    complete,
    asksFreely: options.provider.answersQuestions === true,
  };
  const asked = questionsIn(input);
  const questions = planQuestions(input, asked);
  const basis = planBasis(input, asked);
  const assumptions = planAssumptions(input, asked);
  // In order of what matters most, because a long report can reach the limit.
  const noted = planNoteMeanings(input);
  const stated = planStatedValues(input, asked);
  const others = [
    // Read from the words alone, so no pair the model is later refused can hide them.
    planSoleCause(input, asked),
    planGenerality(input, asked),
    planDocumentStatus(input, asked),
    planDenials(input, asked),
    planStrength(input, asked),
    planDelay(input),
    planVersions(input),
    planScope(input, asked),
    // Last, so that a check with more to say about a pair comes first.
    planClashes(input, asked),
  ];
  const { answers, answeredBy, unanswered, skipped } = await askRelations(
    [
      ...questions.tasks,
      ...noted.tasks,
      ...stated.tasks,
      ...others.flatMap(({ tasks }) => tasks),
      ...assumptions.tasks,
      ...basis.tasks,
    ],
    options,
  );
  const read = questions.read(answers);
  const assumed = assumptions.read(answers);
  const reasons = basis.read(answers);
  const explained = noted.read(answers);
  const values = stated.read(answers);
  // One pair is shown once, by the check that can say which values differ.
  const pairOf = (texts: readonly string[]): string => [...texts].sort().join("\n");
  const valued = new Set(values.map(({ texts }) => pairOf(texts)));
  const paragraphAt = new Map(sentences.map(({ start, paragraphId }) => [start, paragraphId]));
  /** One sentence against two in a row in another paragraph is one thing to settle. */
  const reported = new Set<string>();
  const alreadySaid = (places: ArgumentFinding["places"]): boolean => {
    const [first, second] = places;
    if (first === undefined || second === undefined) return false;
    const [one, other] = [first, second].map(({ start }) => paragraphAt.get(start) ?? `${start}`);
    const seen = [`${first.start}|${other}`, `${second.start}|${one}`];
    const known = one !== other && seen.some((key) => reported.has(key));
    seen.forEach((key) => reported.add(key));
    return known;
  };
  const findings: ArgumentFinding[] = [
    ...read.findings,
    ...explained.findings,
    ...others
      .flatMap((plan) => plan.read(answers))
      .filter(({ check, places }) => {
        if (!["denial", "strength"].includes(check)) return true;
        const pair = pairOf(places.map(({ text }) => text));
        if (valued.has(pair)) return false;
        // A report can repeat both sentences, in either order.
        if (check !== "denial") return true;
        valued.add(pair);
        return !alreadySaid(places);
      }),
    ...assumed.findings,
    ...reasons.findings,
  ];
  return {
    report: {
      findings: onceEach([...new Map(findings.map((finding) => [finding.key, finding])).values()]),
      questions: read.questions,
      assumptions: assumed.assumptions,
      opinions: reasons.opinions,
      notes: { sent: notes.length, compared: explained.notes },
    },
    values,
    answeredBy,
    unanswered,
    skipped:
      skipped +
      [...others, stated, assumptions].reduce((sum, plan) => sum + (plan.skipped ?? 0), 0),
  };
}
