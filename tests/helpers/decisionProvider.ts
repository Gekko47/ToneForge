/** A decision model that answers from a script. It shows the plumbing, not how well one judges. */
import type { LlmProvider, LlmRequest, TypedQuestion } from "../../src/ai/providers/LlmProvider";

export type DecisionScript = (
  name: string,
  question: TypedQuestion,
  request: LlmRequest,
) => number | string | undefined;

export function decisionProvider(
  answer: DecisionScript,
  model = "maker-d/decider",
): LlmProvider & { readonly requests: LlmRequest[] } {
  const requests: LlmRequest[] = [];
  return {
    name: "openrouter",
    answersQuestions: true,
    requests,
    complete(request) {
      requests.push(request);
      const answers = Object.entries(request.questions ?? {}).flatMap(([name, question]) => {
        const given = answer(name, question, request);
        if (given === undefined) return [];
        return [
          [
            name,
            typeof given === "number"
              ? { type: "noul", noul: given }
              : { type: "choice", choice: given, probabilities: { [given]: 0.95 } },
          ],
        ];
      });
      return Promise.resolve({ text: JSON.stringify(Object.fromEntries(answers)), model });
    },
  };
}
