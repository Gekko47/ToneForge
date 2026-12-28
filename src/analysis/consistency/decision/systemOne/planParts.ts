/**
 * Divide a decision plan into requests the model can finish answering.
 *
 * One reply has one output limit, so sixty questions in one request risk every
 * answer at once. Questions about the same comparison stay together, because
 * they are answered from the same two statements.
 */
import type { DecisionPlan, DecisionQuestion } from "@/analysis/consistency/contracts/plan";

/** About this many questions go in one request. */
export const QUESTIONS_PER_REQUEST = 10;

function withQuestions(plan: DecisionPlan, questions: DecisionQuestion[]): DecisionPlan {
  const subjects = new Set(questions.map((question) => question.subjectId));
  return {
    ...plan,
    questions,
    projectedStates: plan.projectedStates.filter((state) => subjects.has(state.candidateId)),
    expandedContext: plan.expandedContext.filter((entry) => subjects.has(entry.candidateId)),
  };
}

/** The plan as one or more plans of about `size` questions, in the order asked. */
export function planParts(
  plan: DecisionPlan,
  size: number = QUESTIONS_PER_REQUEST,
): DecisionPlan[] {
  const bySubject = new Map<string, DecisionQuestion[]>();
  plan.questions.forEach((question) => {
    bySubject.set(question.subjectId, [...(bySubject.get(question.subjectId) ?? []), question]);
  });
  const parts: DecisionQuestion[][] = [];
  bySubject.forEach((questions) => {
    const current = parts.at(-1);
    if (current === undefined || current.length + questions.length > size)
      parts.push([...questions]);
    else current.push(...questions);
  });
  return parts.map((questions) => withQuestions(plan, questions));
}

/** The plan in two halves, or nothing when it holds a single question. */
export function planHalves(plan: DecisionPlan): DecisionPlan[] {
  if (plan.questions.length < 2) return [];
  const half = Math.ceil(plan.questions.length / 2);
  const parts = planParts(plan, half);
  if (parts.length > 1) return parts;
  return [plan.questions.slice(0, half), plan.questions.slice(half)].map((questions) =>
    withQuestions(plan, questions),
  );
}
