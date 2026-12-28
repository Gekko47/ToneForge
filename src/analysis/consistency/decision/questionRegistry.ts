/**
 * Question registry (R5, original §17, §19).
 *
 * Versioned registry of all E-questions mapped to typed DecisionQuestions
 * per C-check profile. The registry is the contract between the plan
 * compiler and the decision provider.
 */

import type { ConsistencyCheckId } from "../contracts/registry";
import type { DecisionQuestion } from "../contracts/plan";
import type { EQuestion } from "../comparison/deterministicEvaluationResolver";
import {
  BINARY_MEANINGS,
  CHOICE_MEANINGS,
  binaryPrompt,
  choicePrompt,
  type BinaryQuestion,
  type ChoiceQuestion,
} from "./questionMeanings";
import { evaluationProfile, allRelevantEQuestions } from "../comparison/evaluationProfiles";

/** Version of the question set. Increment when questions change. */
export const QUESTION_SET_VERSION = "2.0";

/** A registry entry mapping an E-question to a typed DecisionQuestion. */
export interface QuestionRegistryEntry {
  readonly eQuestion: EQuestion;
  readonly decisionQuestion: DecisionQuestion;
  /** Which checks this question applies to. */
  readonly checks: readonly ConsistencyCheckId[];
}

/** The question registry. */
export interface QuestionRegistry {
  readonly version: string;
  readonly entries: readonly QuestionRegistryEntry[];
  /** Get the decision question for an E-question and check. */
  getQuestion(eQuestion: EQuestion, checkId: ConsistencyCheckId): DecisionQuestion | undefined;
  /** Get all questions for a check. */
  getQuestionsForCheck(checkId: ConsistencyCheckId): readonly DecisionQuestion[];
}

/** The question as one check asks it: C3 asks about dates in its own words. */
function questionForCheck(
  { eQuestion, decisionQuestion }: QuestionRegistryEntry,
  checkId: ConsistencyCheckId,
): DecisionQuestion {
  return eQuestion === "E-TEMPORAL-COMPARABLE"
    ? { ...decisionQuestion, prompt: binaryPrompt(eQuestion, checkId) }
    : decisionQuestion;
}

/** Build the registry from evaluation profiles. */
export function buildQuestionRegistry(): QuestionRegistry {
  const entries: QuestionRegistryEntry[] = [];

  // Map each E-question to a typed DecisionQuestion
  // The mapping is based on the question's nature (binary, choice, score)
  const questionMap = new Map<EQuestion, DecisionQuestion>();

  (Object.keys(BINARY_MEANINGS) as BinaryQuestion[]).forEach((eq) => {
    questionMap.set(eq, {
      kind: "binary",
      id: eq,
      prompt: binaryPrompt(eq),
      subjectId: "",
      requestedContext: [],
    });
  });

  (Object.keys(CHOICE_MEANINGS) as ChoiceQuestion[]).forEach((eq) => {
    questionMap.set(eq, {
      kind: "choice",
      id: eq,
      prompt: choicePrompt(eq),
      subjectId: "",
      options: Object.keys(CHOICE_MEANINGS[eq].options),
      requestedContext: [],
    });
  });

  // Build entries from all relevant E-questions
  for (const eq of allRelevantEQuestions()) {
    const base = questionMap.get(eq);
    if (base !== undefined) {
      // Find which checks use this question
      const checks: ConsistencyCheckId[] = [];
      for (const checkId of [
        "C1",
        "C2",
        "C3",
        "C4",
        "C5",
        "C6",
        "C7",
        "C8",
        "C9",
        "C10",
      ] as ConsistencyCheckId[]) {
        const profile = evaluationProfile(checkId);
        if (profile.relevantEQuestions.includes(eq)) {
          checks.push(checkId);
        }
      }
      entries.push({
        eQuestion: eq,
        decisionQuestion: { ...base }, // subjectId filled at compile time
        checks,
      });
    }
  }

  return {
    version: QUESTION_SET_VERSION,
    entries,
    getQuestion(eQuestion: EQuestion, checkId: ConsistencyCheckId): DecisionQuestion | undefined {
      const entry = entries.find((e) => e.eQuestion === eQuestion && e.checks.includes(checkId));
      return entry === undefined ? undefined : questionForCheck(entry, checkId);
    },
    getQuestionsForCheck(checkId: ConsistencyCheckId): readonly DecisionQuestion[] {
      return entries
        .filter((e) => e.checks.includes(checkId))
        .map((e) => questionForCheck(e, checkId));
    },
  };
}

/** The singleton registry instance. */
export const QUESTION_REGISTRY = buildQuestionRegistry();
