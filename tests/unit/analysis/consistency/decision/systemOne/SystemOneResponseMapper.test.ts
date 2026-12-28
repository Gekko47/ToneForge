import { describe, expect, it } from "vitest";
import { SystemOneResponseMapper } from "@/analysis/consistency/decision/systemOne/SystemOneResponseMapper";
import type { DecisionPlan } from "@/analysis/consistency/contracts";
import type { LlmResponse } from "@/ai/providers/LlmProvider";

describe("R5 decision: SystemOneResponseMapper", () => {
  function createPlan(): DecisionPlan {
    return {
      revision: "doc-1",
      questions: [
        {
          kind: "binary",
          id: "E-VALUE-INCOMPATIBLE",
          prompt: "Are the values incompatible after unit conversion?",
          subjectId: "cand-1",
          requestedContext: [],
        },
        {
          kind: "binary",
          id: "E-PERIOD-INCOMPATIBLE",
          prompt: "Are the periods incompatible?",
          subjectId: "cand-1",
          requestedContext: [],
        },
      ],
      projectedStates: [],
      budget: { maxQuestions: 60, maxExpansions: 20 },
      allowUnredacted: false,
      expandedContext: [],
    };
  }

  function response(text: string): LlmResponse {
    return { text, model: "mock" };
  }

  it("keeps the valid answers and drops a malformed item", () => {
    const mapper = new SystemOneResponseMapper();
    const text = JSON.stringify([
      { questionId: "E-VALUE-INCOMPATIBLE", answer: true, confidence: 0.9 },
      { questionId: "E-PERIOD-INCOMPATIBLE" },
    ]);

    const answers = mapper.map(response(text), createPlan());

    expect(mapper.parseFailed).toBe(false);
    expect(answers[0]).toMatchObject({ question: "E-VALUE-INCOMPATIBLE", answer: true });
    expect(answers[1]).toMatchObject({
      question: "E-PERIOD-INCOMPATIBLE",
      answer: "unclear",
      reasoning: "Missing from model response",
    });
  });

  it("reports a parse failure only when the response is not a JSON array", () => {
    const mapper = new SystemOneResponseMapper();
    const answers = mapper.map(response("I cannot answer that."), createPlan());

    expect(mapper.parseFailed).toBe(true);
    expect(answers.every((answer) => answer.answer === "unclear")).toBe(true);
  });

  type QuestionForTest = DecisionPlan["questions"][number];

  const BINARY_QUESTION: QuestionForTest = {
    kind: "binary",
    id: "Q-BIN",
    prompt: "Is the statement true?",
    subjectId: "cand-1",
    requestedContext: [],
  };

  const CHOICE_QUESTION: QuestionForTest = {
    kind: "choice",
    id: "Q-CHOICE",
    prompt: "Which option applies?",
    subjectId: "cand-1",
    options: ["a", "b"],
    requestedContext: [],
  };

  const SCORE_QUESTION: QuestionForTest = {
    kind: "score",
    id: "Q-SCORE",
    prompt: "How confident is the source?",
    subjectId: "cand-1",
    min: 0,
    max: 10,
    requestedContext: [],
  };

  function planWith(...questions: QuestionForTest[]): DecisionPlan {
    return { ...createPlan(), questions };
  }

  it.each([
    [
      "binary non-boolean",
      BINARY_QUESTION,
      { answer: "perhaps" },
      "Expected boolean for binary question, got string",
    ],
    [
      "choice non-string",
      CHOICE_QUESTION,
      { answer: 2 },
      "Expected string for choice question, got number",
    ],
    [
      "score non-number",
      SCORE_QUESTION,
      { answer: "high" },
      "Expected number for score question, got string",
    ],
    ["choice not in options", CHOICE_QUESTION, { answer: "c" }, 'Choice "c" not in options: a, b'],
    ["score out of range", SCORE_QUESTION, { answer: 11 }, "Score 11 out of range [0, 10]"],
  ])(
    "turns a malformed %s answer into an unclear answer with its reason",
    (_label, question, rawAnswer, reasoning) => {
      const mapper = new SystemOneResponseMapper();
      const text = JSON.stringify([{ questionId: question.id, ...rawAnswer }]);

      const answers = mapper.map(response(text), planWith(question));

      expect(mapper.parseFailed).toBe(false);
      expect(answers).toEqual([
        {
          question: question.id,
          answer: "unclear",
          confidence: 0,
          provenance: "system_one",
          reasoning,
        },
      ]);
    },
  );

  it.each([
    [true, true],
    [false, false],
    ["yes", true],
    ["No", false],
    [" TRUE ", true],
    ["false", false],
    ["unclear", "unclear"],
  ])("reads the binary answer %j the prompt permits", (given, expected) => {
    const text = JSON.stringify([{ questionId: BINARY_QUESTION.id, answer: given }]);
    const [answer] = new SystemOneResponseMapper().map(response(text), planWith(BINARY_QUESTION));
    expect(answer?.answer).toBe(expected);
  });

  it("reads a choice in any case as the option it names", () => {
    const text = JSON.stringify([{ questionId: CHOICE_QUESTION.id, answer: " B " }]);
    const [answer] = new SystemOneResponseMapper().map(response(text), planWith(CHOICE_QUESTION));
    expect(answer?.answer).toBe("b");
  });

  it("keeps an answer whose optional fields are null", () => {
    const text = JSON.stringify([
      { questionId: BINARY_QUESTION.id, answer: true, confidence: null, reasoning: null },
    ]);
    const [answer] = new SystemOneResponseMapper().map(response(text), planWith(BINARY_QUESTION));
    expect(answer).toEqual({
      question: BINARY_QUESTION.id,
      answer: true,
      confidence: 0.5,
      provenance: "system_one",
    });
  });

  it.each([
    ["below zero", -0.1],
    ["above one", 1.1],
  ])("defaults confidence to 0.5 when it is %s", (_label, confidence) => {
    const mapper = new SystemOneResponseMapper();
    const text = JSON.stringify([{ questionId: BINARY_QUESTION.id, answer: true, confidence }]);

    const answers = mapper.map(response(text), planWith(BINARY_QUESTION));

    expect(answers).toEqual([
      {
        question: BINARY_QUESTION.id,
        answer: true,
        confidence: 0.5,
        provenance: "system_one",
      },
    ]);
  });

  it("keeps valid binary, choice, and score answers with their confidence", () => {
    const mapper = new SystemOneResponseMapper();
    const plan = planWith(BINARY_QUESTION, CHOICE_QUESTION, SCORE_QUESTION);
    const text = JSON.stringify([
      { questionId: BINARY_QUESTION.id, answer: false, confidence: 0.25 },
      { questionId: CHOICE_QUESTION.id, answer: "b", confidence: 0.5 },
      { questionId: SCORE_QUESTION.id, answer: 7, confidence: 0.75 },
    ]);

    const answers = mapper.map(response(text), plan);

    expect(mapper.parseFailed).toBe(false);
    expect(answers).toEqual([
      {
        question: BINARY_QUESTION.id,
        answer: false,
        confidence: 0.25,
        provenance: "system_one",
      },
      {
        question: CHOICE_QUESTION.id,
        answer: "b",
        confidence: 0.5,
        provenance: "system_one",
      },
      {
        question: SCORE_QUESTION.id,
        answer: 7,
        confidence: 0.75,
        provenance: "system_one",
      },
    ]);
  });
});
