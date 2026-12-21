import { describe, expect, it } from "vitest";
import { DeterministicCoverageSchema } from "../../../../src/analysis/deterministic/contracts";

const BASE_COVERAGE = {
  coverageFingerprint: "scopes|body",
};

describe("deterministic coverage contracts", () => {
  it("defaults skippedRuleGroups to an empty list", () => {
    const parsed = DeterministicCoverageSchema.parse(BASE_COVERAGE);
    expect(parsed.skippedRuleGroups).toEqual([]);
  });

  it("accepts a coverage record that omits the additive field", () => {
    const parsed = DeterministicCoverageSchema.parse({
      ...BASE_COVERAGE,
      requestedScopes: ["body"],
      examinedScopes: ["body"],
    });
    expect(parsed.skippedRuleGroups).toEqual([]);
  });

  it("validates skipped group entries", () => {
    const parsed = DeterministicCoverageSchema.parse({
      ...BASE_COVERAGE,
      skippedRuleGroups: [{ group: "typography", reason: "requires a style profile" }],
    });
    expect(parsed.skippedRuleGroups).toEqual([
      { group: "typography", reason: "requires a style profile" },
    ]);
    expect(() =>
      DeterministicCoverageSchema.parse({
        ...BASE_COVERAGE,
        skippedRuleGroups: [{ group: "", reason: "requires a style profile" }],
      }),
    ).toThrow();
  });
});
