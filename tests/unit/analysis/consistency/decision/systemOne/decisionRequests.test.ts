import { describe, expect, it } from "vitest";
import {
  LlmError,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
} from "@/ai/providers/LlmProvider";
import type { DecisionPlan } from "@/analysis/consistency/contracts";
import { SystemOneDecisionProvider } from "@/analysis/consistency/decision/systemOne/SystemOneDecisionProvider";
import { cachedDecisions, createDecisionCache } from "@/analysis/consistency/recheck/decisionCache";

/** `perSubject` questions about each of `subjects` comparisons. */
function planOf(subjects: number, perSubject: number): DecisionPlan {
  return {
    revision: "doc",
    questions: Array.from({ length: subjects * perSubject }, (_, index) => {
      const subjectId = `cand-${Math.floor(index / perSubject)}`;
      return {
        kind: "binary" as const,
        id: `${subjectId}:Q${index % perSubject}`,
        prompt: "Do they differ?",
        subjectId,
        requestedContext: [],
      };
    }),
    projectedStates: [],
    budget: { maxQuestions: 60, maxExpansions: 0 },
    allowUnredacted: true,
    expandedContext: [],
  };
}

const idsIn = (request: LlmRequest): string[] =>
  [...request.prompt.matchAll(/^Question (\S+) \(/gm)].map((match) => match[1] ?? "");
const answersTo = (ids: readonly string[]): string =>
  JSON.stringify(ids.map((questionId) => ({ questionId, answer: true, confidence: 0.9 })));

function scripted(reply: (ids: string[], call: number) => Promise<LlmResponse> | LlmResponse) {
  const asked: string[][] = [];
  const provider: LlmProvider = {
    name: "scripted",
    complete: async (request) => {
      const ids = idsIn(request);
      asked.push(ids);
      return reply(ids, asked.length);
    },
  };
  return { provider, asked };
}

const evaluate = (provider: LlmProvider, plan: DecisionPlan) =>
  new SystemOneDecisionProvider(provider).evaluate(plan, undefined, { includeRawText: true });

describe("decision requests", () => {
  it("asks about ten questions at a time and never divides a comparison", async () => {
    const { provider, asked } = scripted((ids) => ({
      text: answersTo(ids),
      model: "m",
      usage: { inputTokens: 5, outputTokens: 2 },
    }));
    const plan = planOf(20, 3);
    const { answers, providerMetadata } = await evaluate(provider, plan);
    expect(asked).toHaveLength(7);
    asked.forEach((ids) => expect(ids.length).toBeLessThanOrEqual(10));
    const homes = asked.map((ids) => new Set(ids.map((id) => id.split(":")[0])));
    expect(homes.reduce((sum, home) => sum + home.size, 0)).toBe(20);
    expect(answers.map((answer) => answer.question)).toEqual(plan.questions.map((q) => q.id));
    expect(providerMetadata).toMatchObject({ tokensIn: 35, tokensOut: 14, parseFailed: false });
  });

  it.each([0.25, 0.5, 0.75])("answers everything when a reply stops at %d", async (share) => {
    const { provider, asked } = scripted((ids, call) => {
      const text = answersTo(ids);
      return call === 1
        ? { text: text.slice(0, Math.floor(text.length * share)), model: "m" }
        : { text, model: "m" };
    });
    const { answers, providerMetadata } = await evaluate(provider, planOf(3, 3));
    expect(answers).toHaveLength(9);
    expect(answers.every((answer) => answer.answer === true)).toBe(true);
    expect(providerMetadata.parseFailed).toBe(false);
    expect(asked.map((ids) => ids.length)).toEqual([9, 3, 3, 3]);
  });

  it("says so when the smaller requests are cut off too", async () => {
    const { provider, asked } = scripted(() => ({ text: '[{"questionId":', model: "m" }));
    const { answers, providerMetadata } = await evaluate(provider, planOf(1, 4));
    expect(asked.map((ids) => ids.length)).toEqual([4, 2, 2]);
    expect(answers.map((answer) => answer.answer)).toEqual(Array(4).fill("unclear"));
    expect(providerMetadata.parseFailed).toBe(true);
  });

  it("loses only the questions of a request that failed", async () => {
    const { provider } = scripted((ids) =>
      ids.includes("cand-0:Q0")
        ? Promise.reject(new LlmError("busy", "scripted", true))
        : { text: answersTo(ids), model: "m" },
    );
    const { answers } = await evaluate(provider, planOf(4, 5));
    expect(answers).toHaveLength(10);
  });

  it("fails when every request failed, or when access is refused", async () => {
    const failing = (retryable: boolean) =>
      scripted(() => Promise.reject(new LlmError("no", "scripted", retryable))).provider;
    await expect(evaluate(failing(true), planOf(4, 5))).rejects.toThrow("no");
    await expect(evaluate(failing(false), planOf(4, 5))).rejects.toThrow("no");
  });

  it("asks again next time for a missing answer, but not for an unclear one", async () => {
    const { provider, asked } = scripted((ids) => ({
      text: JSON.stringify([{ questionId: ids[0], answer: "unclear" }]),
      model: "m",
    }));
    const inner = new SystemOneDecisionProvider(provider);
    const cached = cachedDecisions(inner, createDecisionCache(), { provider: "p", model: "m" });
    const plan = planOf(1, 2);
    plan.questions[1]!.prompt = "Another question?";
    await cached.evaluate(plan, undefined, { includeRawText: true });
    await cached.evaluate(plan, undefined, { includeRawText: true });
    expect(asked).toEqual([["cand-0:Q0", "cand-0:Q1"], ["cand-0:Q1"]]);
  });
});
