import { describe, expect, it } from "vitest";
import type { LlmProvider, LlmRequest } from "@/ai/providers/LlmProvider";
import type { DecisionPlan, DecisionQuestion } from "@/analysis/consistency/contracts/plan";
import { SystemOneDecisionProvider } from "@/analysis/consistency/decision/systemOne/SystemOneDecisionProvider";

const binary = (subjectId: string, name: string): DecisionQuestion => ({
  kind: "binary",
  id: `${subjectId}:${name}`,
  prompt: `Ask ${name}`,
  subjectId,
  requestedContext: [],
});
const TERM: DecisionQuestion = {
  kind: "choice",
  id: "c1:E-DEFINITION-INCOMPATIBLE",
  prompt: "Ask about the term",
  subjectId: "c1",
  options: ["compatible", "incompatible", "unclear"],
  requestedContext: [],
};

const planOf = (questions: DecisionQuestion[]): DecisionPlan => ({
  revision: "doc",
  questions,
  projectedStates: [],
  budget: { maxQuestions: 60, maxExpansions: 0 },
  allowUnredacted: true,
  expandedContext: questions.map(({ subjectId }) => ({
    candidateId: subjectId,
    kind: "CTX-RELATED-CLAIMS",
    content: `Words of ${subjectId}`,
  })),
});

function decisionModel(answers: Record<string, unknown> | string) {
  const asked: LlmRequest[] = [];
  const provider: LlmProvider = {
    name: "openrouter",
    answersQuestions: true,
    complete: async (request) => {
      asked.push(request);
      const text = typeof answers === "string" ? answers : JSON.stringify(answers);
      return { text, model: "typesafe/jev" };
    },
  };
  return { provider, asked };
}

const evaluate = (provider: LlmProvider, plan: DecisionPlan, includeRawText = true) =>
  new SystemOneDecisionProvider(provider).evaluate(plan, undefined, { includeRawText });

describe("asking a decision model", () => {
  it("asks about one comparison at a time, and never mixes their words", async () => {
    const { provider, asked } = decisionModel({ q1: { type: "noul", noul: 0.9 } });
    await evaluate(provider, planOf([binary("c1", "A"), binary("c2", "A")]));
    expect(asked).toHaveLength(2);
    expect(asked[0]?.prompt).toContain("Words of c1");
    expect(asked[0]?.prompt).not.toContain("Words of c2");
    expect(asked[0]?.questions).toEqual({ q1: { type: "noul", instructions: "Ask A" } });
    expect(asked[0]).not.toHaveProperty("systemPrompt");
  });

  it("gives each choice with what it means", async () => {
    const { provider, asked } = decisionModel({});
    await evaluate(provider, planOf([TERM]));
    const question = asked[0]?.questions?.["q1"];
    expect(question).toMatchObject({
      type: "choice",
      instructions: "How is the term used in the two statements?",
      criteria: { compatible: expect.stringContaining("the Works") as string },
    });
    expect(Object.keys((question as { criteria: object }).criteria)).toEqual(TERM.options);
  });

  it("sends nothing without permission to send the text", async () => {
    const { provider, asked } = decisionModel({});
    await expect(evaluate(provider, planOf([TERM]), false)).rejects.toThrow("includeRawText");
    expect(asked).toHaveLength(0);
  });
});

describe("reading its answers", () => {
  const readOne = async (question: DecisionQuestion, answer: unknown) => {
    const { provider } = decisionModel({ q1: answer });
    const { answers, providerMetadata } = await evaluate(provider, planOf([question]));
    return { ...answers[0], parseFailed: providerMetadata.parseFailed };
  };

  it.each([
    [0.99, true, 0.99],
    [0.6, true, 0.6],
    [0.59, "unclear", 0.59],
    [0.5, "unclear", 0.5],
    [0.4, false, 0.6],
    [0.02, false, 0.98],
  ])("reads a likelihood of %d as %s", async (noul, answer, confidence) => {
    const read = await readOne(binary("c1", "A"), { type: "noul", noul });
    expect(read.answer).toBe(answer);
    expect(read.confidence).toBeCloseTo(confidence);
  });

  it("takes a choice only when it is more likely than not", async () => {
    const chosen = (likely: number) => ({
      type: "choice",
      choice: "incompatible",
      probabilities: { incompatible: likely },
    });
    expect(await readOne(TERM, chosen(0.8))).toMatchObject({ answer: "incompatible" });
    expect(await readOne(TERM, chosen(0.4))).toMatchObject({ answer: "unclear" });
  });

  it.each([
    ["a refusal", { type: "refusal" }],
    ["no answer", undefined],
    ["a likelihood out of range", { type: "noul", noul: 7 }],
    ["another kind of answer", { type: "choice", choice: "yes" }],
  ])("leaves the question open on %s", async (_name, answer) => {
    expect(await readOne(binary("c1", "A"), answer)).toMatchObject({
      answer: "unclear",
      confidence: 0,
    });
  });

  it("leaves a choice open when it was not one of the options", async () => {
    const stray = { type: "choice", choice: "maybe", confidence: 0.9 };
    expect(await readOne(TERM, stray)).toMatchObject({ answer: "unclear", confidence: 0 });
  });

  it("says so when the reply cannot be read at all", async () => {
    const { provider } = decisionModel("not JSON");
    const { providerMetadata } = await evaluate(provider, planOf([TERM]));
    expect(providerMetadata.parseFailed).toBe(true);
  });
});
