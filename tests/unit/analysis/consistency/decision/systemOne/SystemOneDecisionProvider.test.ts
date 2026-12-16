import { describe, expect, it, vi } from "vitest";
import {
  LlmError,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
} from "@/ai/providers/LlmProvider";
import { MockAdapter } from "@/ai/providers/mockAdapter";
import type { DecisionPlan } from "@/analysis/consistency/contracts";
import { SystemOneDecisionProvider } from "@/analysis/consistency/decision/systemOne/SystemOneDecisionProvider";

function createPlan(): DecisionPlan {
  return {
    revision: "doc-1",
    questions: [
      {
        kind: "binary",
        id: "cand-1:E-VALUE-INCOMPATIBLE",
        prompt: "Are the values incompatible after unit conversion?",
        subjectId: "cand-1",
        requestedContext: [],
      },
    ],
    projectedStates: [],
    budget: { maxQuestions: 60, maxExpansions: 20 },
    allowUnredacted: true,
    expandedContext: [],
  };
}

describe("R5 decision: SystemOneDecisionProvider", () => {
  it("refuses to compile a plan without the includeRawText opt-in", async () => {
    const complete = vi.fn(async (): Promise<LlmResponse> => ({ text: "[]", model: "stub" }));
    const provider: LlmProvider = { name: "stub", complete };
    const decisionProvider = new SystemOneDecisionProvider(provider, undefined, undefined, 50);

    await expect(decisionProvider.evaluate(createPlan())).rejects.toThrow(/includeRawText: true/);
    expect(complete).not.toHaveBeenCalled();
  });

  it("aborts the underlying request on timeout and classifies it retryable", async () => {
    let observedSignal: AbortSignal | undefined;
    const provider: LlmProvider = {
      name: "hanging",
      complete: (request: LlmRequest) => {
        observedSignal = request.signal;
        return new Promise<LlmResponse>((_resolve, reject) => {
          request.signal?.addEventListener("abort", () => {
            reject(new LlmError("aborted", "hanging", false));
          });
        });
      },
    };
    const decisionProvider = new SystemOneDecisionProvider(provider, undefined, undefined, 20);

    const caught = await decisionProvider
      .evaluate(createPlan(), undefined, { includeRawText: true })
      .catch((error: unknown) => error);

    expect(caught).toBeInstanceOf(LlmError);
    expect((caught as LlmError).retryable).toBe(true);
    expect((caught as LlmError).message).toContain("timed out");
    expect(observedSignal?.aborted).toBe(true);
  });

  it("propagates caller abort to the underlying request as non-retryable", async () => {
    let observedSignal: AbortSignal | undefined;
    let started: (() => void) | undefined;
    const providerStarted = new Promise<void>((resolve) => {
      started = resolve;
    });
    const provider: LlmProvider = {
      name: "slow",
      complete: (request: LlmRequest) => {
        observedSignal = request.signal;
        started?.();
        return new Promise<LlmResponse>((_resolve, reject) => {
          request.signal?.addEventListener("abort", () => {
            reject(new LlmError("aborted", "slow", false));
          });
        });
      },
    };
    const controller = new AbortController();
    const decisionProvider = new SystemOneDecisionProvider(provider, undefined, undefined, 5_000);

    const evaluation = decisionProvider.evaluate(createPlan(), controller.signal, {
      includeRawText: true,
    });
    await providerStarted;
    controller.abort();

    const caught = await evaluation.catch((error: unknown) => error);
    expect(caught).toBeInstanceOf(LlmError);
    expect((caught as LlmError).retryable).toBe(false);
    expect(observedSignal?.aborted).toBe(true);
  });

  it("records parseFailed metadata and unclear answers for an unreadable response", async () => {
    const provider = new MockAdapter({ defaultResponse: "not json" });
    const decisionProvider = new SystemOneDecisionProvider(provider, undefined, undefined, 1_000);

    const evaluation = await decisionProvider.evaluate(createPlan(), undefined, {
      includeRawText: true,
    });

    expect(evaluation.providerMetadata.parseFailed).toBe(true);
    expect(evaluation.providerMetadata.questionSetVersion).toBe("1.0");
    expect(evaluation.answers).toHaveLength(1);
    expect(evaluation.answers[0]?.answer).toBe("unclear");
    expect(evaluation.answers[0]?.confidence).toBe(0);
  });

  it("maps a readable answer and reports provider metadata", async () => {
    const provider = new MockAdapter({
      defaultResponse: JSON.stringify([
        {
          questionId: "cand-1:E-VALUE-INCOMPATIBLE",
          answer: true,
          confidence: 0.9,
          reasoning: "values differ",
        },
      ]),
    });
    const decisionProvider = new SystemOneDecisionProvider(provider, undefined, undefined, 1_000);

    const evaluation = await decisionProvider.evaluate(createPlan(), undefined, {
      includeRawText: true,
    });

    expect(evaluation.providerMetadata.parseFailed).toBe(false);
    expect(evaluation.answers[0]?.answer).toBe(true);
    expect(evaluation.answers[0]?.confidence).toBe(0.9);
  });
});
