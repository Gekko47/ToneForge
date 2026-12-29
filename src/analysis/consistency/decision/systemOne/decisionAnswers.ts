/**
 * Put a plan's questions to a decision model, and read what comes back.
 *
 * Such a model writes no text. For a yes/no question it returns how likely "yes"
 * is, and for a choice the option that fits and how likely each one is. A middling
 * figure is "unclear", never a finding.
 */
import { z } from "zod";
import type { TypedQuestion } from "@/ai/providers/LlmProvider";
import type { DecisionPlan, DecisionQuestion } from "@/analysis/consistency/contracts/plan";
import type { EvaluationAnswer } from "@/analysis/consistency/contracts/evaluation";
import { CHOICE_MEANINGS, type ChoiceQuestion } from "../questionMeanings";
import { MISSING_ANSWER } from "./SystemOneResponseMapper";

/** At or above this a yes/no answer is yes; at or below the remainder, no. Not calibrated. */
const SURE = 0.6;
/** A choice less likely than this is not an answer. Not calibrated. */
const CHOSEN = 0.5;

const Probability = z.number().min(0).max(1);
const YesNo = z.object({ type: z.literal("noul"), noul: Probability });
const Choice = z.object({
  type: z.literal("choice"),
  choice: z.string(),
  probabilities: z.record(z.string(), Probability).nullish(),
  confidence: Probability.nullish(),
});

/** The question's name in a request. Plan ids carry document-made keys, so they are not sent. */
const nameOf = (index: number): string => `q${index + 1}`;

function choiceMeaning(
  question: DecisionQuestion,
): (typeof CHOICE_MEANINGS)[ChoiceQuestion] | null {
  const name = question.id.slice(question.subjectId.length + 1);
  return name in CHOICE_MEANINGS ? CHOICE_MEANINGS[name as ChoiceQuestion] : null;
}

/** The plan's questions in the model's own form. A score has no such form, so it is left out. */
export function typedQuestions(plan: DecisionPlan): Record<string, TypedQuestion> {
  return Object.fromEntries(
    plan.questions.flatMap((question, index): [string, TypedQuestion][] => {
      if (question.kind === "score") return [];
      if (question.kind === "binary") {
        return [[nameOf(index), { type: "noul", instructions: question.prompt }]];
      }
      // The examples go with the options they explain, so they are not repeated in the question.
      const meaning = choiceMeaning(question);
      const examples: Readonly<Record<string, string>> = meaning?.options ?? {};
      const criteria = Object.fromEntries(
        question.options.map((option) => [option, examples[option] ?? option]),
      );
      const instructions = meaning?.ask ?? question.prompt;
      return [[nameOf(index), { type: "choice", instructions, criteria }]];
    }),
  );
}

function read(
  question: DecisionQuestion,
  raw: unknown,
): Pick<EvaluationAnswer, "answer" | "confidence"> | undefined {
  if (question.kind === "binary") {
    const parsed = YesNo.safeParse(raw);
    if (!parsed.success) return undefined;
    const yes = parsed.data.noul;
    const confidence = Math.max(yes, 1 - yes);
    return { answer: confidence < SURE ? "unclear" : yes > 0.5, confidence };
  }
  if (question.kind === "choice") {
    const parsed = Choice.safeParse(raw);
    if (!parsed.success || !question.options.includes(parsed.data.choice)) return undefined;
    const { choice, probabilities, confidence: stated } = parsed.data;
    const confidence = probabilities?.[choice] ?? stated ?? undefined;
    if (confidence === undefined) return undefined;
    return { answer: confidence < CHOSEN ? "unclear" : choice, confidence };
  }
  return undefined;
}

function answersIn(text: string): Record<string, unknown> | undefined {
  try {
    return z.record(z.string(), z.unknown()).safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
}

/** One answer for each question. A refusal or anything unexpected counts as not answered. */
export function readDecisionAnswers(
  text: string,
  plan: DecisionPlan,
): { readonly answers: EvaluationAnswer[]; readonly parseFailed: boolean } {
  const found = answersIn(text);
  return {
    parseFailed: found === undefined,
    answers: plan.questions.map((question, index) => {
      const answer = read(question, found?.[nameOf(index)]);
      return answer === undefined
        ? {
            question: question.id,
            answer: "unclear",
            confidence: 0,
            provenance: "system_one",
            reasoning: MISSING_ANSWER,
          }
        : { question: question.id, ...answer, provenance: "system_one" };
    }),
  };
}
