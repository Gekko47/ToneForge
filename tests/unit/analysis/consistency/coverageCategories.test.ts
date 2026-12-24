import { describe, expect, it } from "vitest";
import {
  X_COVERAGE_CATEGORIES,
  XCoverageCategorySchema,
} from "../../../../src/analysis/consistency";
import { ConsistencyIssueSchema } from "../../../../src/analysis/consistency/contracts";
import { coverageCategoriesForIssue } from "../../../../src/analysis/consistency/presentation/coverageCategories";

const base = {
  checkId: "C2",
  outcome: "D-CONFLICT",
  reason: "values-disagree",
  deterministicAnswers: [],
  modelAnswers: [],
};

describe("coverage categories", () => {
  it("has the closed X1-X8 list", () => {
    expect(X_COVERAGE_CATEGORIES).toHaveLength(8);
    expect(XCoverageCategorySchema.safeParse("X9").success).toBe(false);
  });

  it.each([
    ["a scope check", { checkId: "C10" }],
    ["a qualifier reason", { reason: "derived:D-CONFLICT, different-qualifiers" }],
    ["a scope reason", { reason: "different-scope" }],
    ["a gate reason", { reason: "model-contradicts-proven:E-MODALITY-COMPATIBLE" }],
    ["a model answer", { modelAnswers: [{ question: "E-QUALIFIER-RECONCILES", holds: false }] }],
    ["a proven answer", { deterministicAnswers: [{ question: "E-SCOPE-EXCEPTION", holds: true }] }],
    ["the qualified outcome", { outcome: "D-QUALIFIED-POSITION" }],
  ])("tags %s as X6", (_name, overrides) => {
    expect(coverageCategoriesForIssue({ ...base, ...overrides })).toEqual(["X6"]);
  });

  it.each(["C1", "C2", "C6"])("leaves an unrelated %s issue untagged", (checkId) => {
    expect(coverageCategoriesForIssue({ ...base, checkId })).toEqual([]);
  });

  it("does not tag a pair merely because the question was answered", () => {
    const deterministicAnswers = [{ question: "E-SCOPE-EXCEPTION", holds: false }];
    expect(coverageCategoriesForIssue({ ...base, deterministicAnswers })).toEqual([]);
  });

  it("parses an older issue without the field", () => {
    expect(ConsistencyIssueSchema.shape.coverageCategories.isOptional()).toBe(true);
  });
});
