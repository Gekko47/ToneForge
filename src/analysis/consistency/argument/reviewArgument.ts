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
import type { ArgumentInput } from "./check";
import { planDelay } from "./delay";
import { planDenials } from "./denial";
import { planNoteMeanings } from "./noteMeanings";
import { planQuestions, questionsIn } from "./questions";
import { relatedIn } from "./related";
import { reportSentences } from "./sentences";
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
  };
  const asked = questionsIn(input);
  const questions = planQuestions(input, asked);
  const basis = planBasis(input, asked);
  const assumptions = planAssumptions(input, asked);
  // In order of what matters most, because a long report can reach the limit.
  const noted = planNoteMeanings(input);
  const stated = planStatedValues(input, asked);
  const others = [
    planDenials(input, asked),
    planStrength(input, asked),
    planDelay(input),
    planVersions(input),
  ];
  const { answers, unanswered, skipped } = await askRelations(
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
  const valued = new Set(values.map(({ texts }) => texts.join("\n")));
  const findings: ArgumentFinding[] = [
    ...read.findings,
    ...explained.findings,
    ...others
      .flatMap((plan) => plan.read(answers))
      .filter(
        ({ check, places }) =>
          !["denial", "strength"].includes(check) ||
          !valued.has(places.map(({ text }) => text).join("\n")),
      ),
    ...assumed.findings,
    ...reasons.findings,
  ];
  return {
    report: {
      findings: [...new Map(findings.map((finding) => [finding.key, finding])).values()],
      questions: read.questions,
      assumptions: assumed.assumptions,
      opinions: reasons.opinions,
      notes: { sent: notes.length, compared: explained.notes },
    },
    values,
    unanswered,
    skipped:
      skipped +
      [...others, stated, assumptions].reduce((sum, plan) => sum + (plan.skipped ?? 0), 0),
  };
}
