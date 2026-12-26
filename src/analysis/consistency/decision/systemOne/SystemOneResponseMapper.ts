/**
 * System One response mapper (R5, original §20).
 *
 * Maps the model's raw response to typed EvaluationAnswer objects.
 * Handles binary, choice, and score question types.
 * Malformed output becomes "unclear" at confidence 0.
 *
 * Parsing goes through the shared `parseModelJsonArrayLoose`, so a fenced or
 * prose-wrapped response is read the same way here as everywhere else, a
 * response that is not JSON at all becomes "unclear" rather than a crash, and a
 * single unreadable answer does not discard the answers the model did give.
 */

import { z } from "zod";
import type { LlmResponse } from "@/ai/providers/LlmProvider";
import { parseModelJsonArrayLoose } from "@/ai/providers/modelJson";
import type { DecisionPlan, DecisionQuestion } from "@/analysis/consistency/contracts/plan";
import type { EvaluationAnswer } from "@/analysis/consistency/contracts/evaluation";

/** Raw answer from the model. */
const RawAnswerSchema = z.object({
  questionId: z.string(),
  answer: z.union([z.boolean(), z.string(), z.number()]),
  confidence: z.number().nullish(),
  reasoning: z.string().nullish(),
});

type RawAnswer = z.infer<typeof RawAnswerSchema>;

/** Why a question the reply never answered is unclear: it was not asked successfully. */
export const MISSING_ANSWER = "Missing from model response";

const BINARY_WORDS: Readonly<Record<string, boolean>> = {
  true: true,
  yes: true,
  false: false,
  no: false,
};

const isUnclear = (answer: RawAnswer["answer"]): boolean =>
  typeof answer === "string" && answer.trim().toLowerCase() === "unclear";

/** Read a word the model wrote for a permitted value; anything else is left as it came. */
function readAnswer(question: DecisionQuestion, answer: RawAnswer["answer"]): RawAnswer["answer"] {
  if (typeof answer !== "string") return answer;
  const word = answer.trim().toLowerCase();
  if (question.kind === "binary") return BINARY_WORDS[word] ?? answer;
  if (question.kind === "choice") {
    return question.options.find((option) => option.toLowerCase() === word) ?? answer;
  }
  return answer;
}

/** System One response mapper. */
export class SystemOneResponseMapper {
  /**
   * Whether the last `map()` call could not read the model's output as JSON.
   *
   * A response that is not JSON at all is not the same failure as a response
   * that answers some questions and omits others: the first means the model
   * ignored the output contract, the second is a partial answer. Both become
   * "unclear" answers, but only the first is worth telling the user about, so
   * the distinction is recorded here rather than inferred from the answers.
   */
  parseFailed = false;

  /** Map a model response to typed EvaluationAnswers. */
  map(response: LlmResponse, plan: DecisionPlan): EvaluationAnswer[] {
    const rawAnswers = this.parseResponse(response.text);
    this.parseFailed = rawAnswers === null;
    const answers: EvaluationAnswer[] = [];

    for (const question of plan.questions) {
      const raw = rawAnswers?.find((r) => r.questionId === question.id);
      if (raw === undefined) {
        // Missing answer → unclear at 0 confidence
        answers.push(this.unclearAnswer(question.id, MISSING_ANSWER));
        continue;
      }

      const answer = this.mapAnswer(question, raw);
      answers.push(answer);
    }

    return answers;
  }

  /**
   * Parse the model's JSON response through the shared tolerant parser.
   *
   * Returns `null` — not an empty array — when the text is not JSON at all, so
   * the caller can tell "the model answered nothing" from "the model answered
   * in a shape we cannot read". A JSON array with some unreadable items is
   * readable: the valid answers are kept and only the malformed items fall
   * through to the "Missing from model response" path.
   */
  private parseResponse(text: string): RawAnswer[] | null {
    return parseModelJsonArrayLoose(text, RawAnswerSchema);
  }

  /** Map a raw answer to a typed EvaluationAnswer. */
  private mapAnswer(question: DecisionQuestion, raw: RawAnswer): EvaluationAnswer {
    const answer = readAnswer(question, raw.answer);
    const confidence =
      typeof raw.confidence === "number" && raw.confidence >= 0 && raw.confidence <= 1
        ? raw.confidence
        : 0.5;

    // The model declining to say is an answer, not a malformed one.
    if (question.kind === "binary" && isUnclear(answer)) {
      return { question: question.id, answer: "unclear", confidence, provenance: "system_one" };
    }

    // Validate answer type matches question type
    if (question.kind === "binary" && typeof answer !== "boolean") {
      return this.unclearAnswer(
        question.id,
        `Expected boolean for binary question, got ${typeof answer}`,
      );
    }
    if (question.kind === "choice" && typeof answer !== "string") {
      return this.unclearAnswer(
        question.id,
        `Expected string for choice question, got ${typeof answer}`,
      );
    }
    if (question.kind === "score" && typeof answer !== "number") {
      return this.unclearAnswer(
        question.id,
        `Expected number for score question, got ${typeof answer}`,
      );
    }

    // Validate choice is in options
    if (
      question.kind === "choice" &&
      typeof answer === "string" &&
      !question.options.includes(answer)
    ) {
      return this.unclearAnswer(
        question.id,
        `Choice "${answer}" not in options: ${question.options.join(", ")}`,
      );
    }

    // Validate score is in range
    if (
      question.kind === "score" &&
      typeof answer === "number" &&
      (answer < question.min || answer > question.max)
    ) {
      return this.unclearAnswer(
        question.id,
        `Score ${answer} out of range [${question.min}, ${question.max}]`,
      );
    }

    return {
      question: question.id,
      answer,
      confidence,
      provenance: "system_one",
      reasoning: raw.reasoning ?? undefined,
    };
  }

  /** Create an unclear answer at 0 confidence. */
  private unclearAnswer(questionId: string, reason: string): EvaluationAnswer {
    return {
      question: questionId,
      answer: "unclear",
      confidence: 0,
      provenance: "system_one",
      reasoning: reason,
    };
  }
}
