import { describe, expect, it } from "vitest";
import type { ConsistencyIssue } from "../../../../../src/analysis/consistency/contracts";
import { ComparisonViewSchema } from "../../../../../src/analysis/consistency/contracts";
import { normaliseClaims } from "../../../../../src/analysis/consistency/normalisation";
import {
  attachComparisons,
  explainedDifference,
} from "../../../../../src/analysis/consistency/presentation/comparisonView";
import {
  EXPLAINED_REASONS,
  headlineFor,
  NEXT_STEPS,
} from "../../../../../src/analysis/consistency/presentation/explanations";
import { verdictClassFor } from "../../../../../src/analysis/consistency/presentation/verdictClass";
import { claim } from "../../../../fixtures/consistencyClaims";

const BANNED = /\bC\d+\b|\bE-|\bD-|fingerprint|cluster|\bwrong\b|\bcorrect\b/i;

const said = (id: string, raw: string) =>
  claim({
    id,
    subjectIds: ["entity-works"],
    predicate: { text: "the completion period" },
    values: [{ raw }],
  });

const verified = {
  tier: "direct",
  confidence: "high",
  label: "found by direct comparison",
} as const;

function issue(ids: [string, string], overrides: Partial<ConsistencyIssue> = {}): ConsistencyIssue {
  return {
    checkId: "C2",
    fingerprint: ids.join(),
    title: "t",
    detail: "d",
    severity: "warning",
    confidence: 0.9,
    actionable: true,
    nodeIds: [...ids],
    evidence: { left: "l", right: "r", sectionLeft: "", sectionRight: "" },
    verdict: "contradiction",
    outcome: "D-CONFLICT",
    verification: verified,
    whyConfidence: [
      { label: "Same entity", strength: "Proven · deterministic", provenance: "deterministic" },
      {
        label: "Same scope",
        strength: "Disproven · deterministic",
        provenance: "deterministic",
      },
    ],
    ...overrides,
  };
}

const claimsOf = (...raws: string[]) =>
  normaliseClaims(raws.map((raw, index) => said(`c${index}`, raw)));

const viewOf = (raws: string[], overrides?: Partial<ConsistencyIssue>) =>
  attachComparisons([issue(["c0", "c1"], overrides)], claimsOf(...raws))[0]!.comparison!;

describe("comparison view", () => {
  it("asks for a decision between a pair", () => {
    const view = viewOf(["40 days", "60 days"]);
    expect(ComparisonViewSchema.parse(view)).toEqual(view);
    expect(view).toMatchObject({ verdictClass: "conflict", clusterSize: 2 });
    expect(view.majorityCount).toBeUndefined();
    expect(view.decision.question).toContain("keep");
    expect(view.confidence).toEqual({
      level: "high",
      sentence: "This was found by direct comparison.",
    });
    expect(view.checks.slice(0, 1)).toEqual([{ label: "Same subject", result: "passed" }]);
    expect(view.checks.find((check) => check.label === "Same scope")?.result).toBe("failed");
    expect(view.checks.find((check) => check.label === "Same period")?.result).toBe(
      "not_applicable",
    );
  });

  it("treats an even split as a conflict", () => {
    expect(viewOf(["40 days", "60 days", "40 days", "60 days"]).verdictClass).toBe("conflict");
  });

  it("shows a minority statement against the majority, with counts and locations", () => {
    const view = viewOf(["60 days", ...Array<string>(7).fill("40 days")]);
    expect(view).toMatchObject({ verdictClass: "differs", majorityCount: 7, clusterSize: 8 });
    expect(view.positions.map((position) => [position.count, position.outlier])).toEqual([
      [7, false],
      [1, true],
    ]);
    expect(view.positions[0]?.locations).toHaveLength(5);
  });

  it("keeps an excerpt within 240 characters", () => {
    const long = claim({
      id: "c0",
      evidence: { ...said("x", "1").evidence, exactText: "x".repeat(400) },
    });
    const view = attachComparisons([issue(["c0", "c0"])], normaliseClaims([long]))[0]!.comparison!;
    expect(view.positions[0]?.locations[0]?.excerpt).toHaveLength(240);
    expect(view.positions[0]?.value).toBe("Stated");
  });

  it("is deterministic and free of internal terms", () => {
    const view = viewOf(["40 days", "60 days"]);
    expect(viewOf(["40 days", "60 days"])).toEqual(view);
    const primary = [
      view.headline,
      view.nextStep,
      view.decision.question ?? "",
      view.confidence.sentence,
      ...view.checks.map((check) => check.label),
      ...Object.values(NEXT_STEPS),
      ...Object.values(EXPLAINED_REASONS),
    ];
    const checks = ["C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8", "C9", "C10"] as const;
    checks.forEach((check) => {
      (["conflict", "differs", "possible"] as const).forEach((kind) => {
        primary.push(headlineFor(check, kind, 6));
      });
    });
    primary.forEach((text) => expect(text).not.toMatch(BANNED));
  });

  it("classifies 500 issues within 100 ms", () => {
    const claims = claimsOf(...Array.from({ length: 1_000 }, (_u, i) => `${i % 3} days`));
    const issues = Array.from({ length: 500 }, (_u, i) => issue([`c${i * 2}`, `c${i * 2 + 1}`]));
    const started = performance.now();
    attachComparisons(issues, claims);
    expect(performance.now() - started).toBeLessThan(100);
  });
});

describe("verdict class", () => {
  const cluster = { size: 2, majority: null, involvesMinority: false };
  it.each([
    [{ verdict: "unclear", outcome: "D-AMBIGUOUS" }, "possible"],
    [{ verdict: "contradiction", outcome: "D-CONFLICT" }, "possible"],
    [
      {
        verdict: "contradiction",
        outcome: "D-CONFLICT",
        verification: { tier: "possible", confidence: "low", label: "not confirmed" },
      },
      "possible",
    ],
    [{ verdict: "contradiction", outcome: "D-CONFLICT", verification: verified }, "conflict"],
    [{ verdict: "notAConflict", outcome: "D-DIFFERENT-SCOPE" }, "explained"],
    [{ verdict: "notAConflict", outcome: "D-CONSISTENT" }, "possible"],
  ] as const)("classes %o as %s", (input, expected) => {
    expect(verdictClassFor(input, cluster)).toBe(expected);
  });

  it("explains only listed outcomes with both statements", () => {
    const [left, right] = claimsOf("1", "2");
    expect(explainedDifference("D-DIFFERENT-PERIOD", [left, right])[0]?.reason).toContain(
      "periods",
    );
    expect(explainedDifference("D-CONSISTENT", [left, right])).toEqual([]);
    expect(explainedDifference("D-DIFFERENT-PERIOD", [left, undefined])).toEqual([]);
  });
});
