import { describe, expect, it } from "vitest";
import { deriveDOutcome } from "../../../../../src/analysis/consistency/comparison/dDerivation";
import {
  answerHolds,
  BINARY_MEANINGS,
  CHOICE_MEANINGS,
} from "../../../../../src/analysis/consistency/decision/questionMeanings";
import { QUESTION_REGISTRY } from "../../../../../src/analysis/consistency/decision/questionRegistry";

const VECTOR = { sameSubject: true };

const promptFor = (id: string, check: "C2" | "C3" = "C2") =>
  QUESTION_REGISTRY.getQuestionsForCheck(check).find((question) => question.id === id)?.prompt;

describe("what each decision question means (AI-9)", () => {
  it("gives every yes-or-no question an example of true and of false", () => {
    for (const { decisionQuestion } of QUESTION_REGISTRY.entries) {
      if (decisionQuestion.kind !== "binary") continue;
      expect(decisionQuestion.prompt, decisionQuestion.id).toMatch(
        /\? True, for example: .+\. False, for example: .+\.$/,
      );
    }
    for (const [id, { whenTrue, whenFalse }] of Object.entries(BINARY_MEANINGS)) {
      expect(whenTrue as string, id).not.toBe(whenFalse);
    }
  });

  it("gives every choice an example of each permitted answer", () => {
    for (const { decisionQuestion } of QUESTION_REGISTRY.entries) {
      if (decisionQuestion.kind !== "choice") continue;
      for (const option of decisionQuestion.options) {
        expect(decisionQuestion.prompt, decisionQuestion.id).toContain(`${option}: `);
      }
    }
    expect(Object.keys(CHOICE_MEANINGS)).toHaveLength(3);
  });

  it("asks about replacement the way the outcome rules read it", () => {
    // True means neither replaces the other; false is an updated position.
    expect(promptFor("E-UPDATE-SUPERSEDES")).toContain("neither presented as replacing the other");
    const outcome = (holds: boolean) =>
      deriveDOutcome("C2", VECTOR, [{ question: "E-UPDATE-SUPERSEDES", holds, reason: "" }]);
    expect(outcome(false)).toBe("D-UPDATED-POSITION");
    expect(outcome(true)).not.toBe("D-UPDATED-POSITION");
  });

  it("asks whether both dates can be right only where the date is the fact compared", () => {
    expect(promptFor("E-TEMPORAL-COMPARABLE", "C3")).toContain("Can both dates be right?");
    expect(promptFor("E-TEMPORAL-COMPARABLE", "C2")).toContain("same date or period");
    const outcome = (check: string) =>
      deriveDOutcome(check, VECTOR, [
        { question: "E-TEMPORAL-COMPARABLE", holds: false, reason: "" },
      ]);
    expect(outcome("C3")).toBe("D-CONFLICT");
    expect(outcome("C2")).toBe("D-FORECAST-VS-ACTUAL");
  });

  it("treats a section that only partly does what it promised as a possible conflict", () => {
    const outcome = (answer: string) =>
      deriveDOutcome("C9", VECTOR, [
        { question: "E-SECTION-FULFILS-PROMISE", holds: answerHolds(answer), reason: "" },
      ]);
    expect(outcome("partial")).toBe("D-CONFLICT");
    expect(outcome("contradicts")).toBe("D-CONFLICT");
    expect(outcome("fulfils")).not.toBe("D-CONFLICT");
  });

  it.each([
    [true, true],
    ["incompatible", true],
    ["contradicts", true],
    ["partial", true],
    [false, false],
    ["compatible", false],
    ["supports", false],
    ["neutral", false],
    ["fulfils", false],
    ["unclear", false],
    [undefined, false],
  ])("reads the answer %s as holding: %s", (answer, holds) => {
    expect(answerHolds(answer)).toBe(holds);
  });
});
