import { describe, expect, it } from "vitest";
import type { ExpertReportClaim } from "../../../../src/analysis/consistency/contracts";
import { retrieveCandidates } from "../../../../src/analysis/consistency/candidates";
import { resolveCandidate } from "../../../../src/analysis/consistency/comparison/deterministicEvaluationResolver";
import { buildIndices } from "../../../../src/analysis/consistency/indices";
import {
  buildAliasIndex,
  collectAliasEntries,
  normaliseClaims,
} from "../../../../src/analysis/consistency/normalisation";
import { claim } from "../../../fixtures/consistencyClaims";

function run(claims: ExpertReportClaim[], maxPerSubject = 400) {
  const normalised = normaliseClaims(claims);
  const result = retrieveCandidates({
    indices: buildIndices(normalised),
    aliases: buildAliasIndex(collectAliasEntries(claims)),
    maxPerSubject,
    checks: ["C5"],
  });
  return { ...result, normalised };
}

const said = (id: string, text: string, extra: Partial<ExpertReportClaim> = {}) =>
  claim({ id, predicate: { text }, ...extra });

const pairs = (result: ReturnType<typeof run>) => result.candidates.map((c) => [...c.claimIds]);

describe("C5 definitions", () => {
  it.each([
    "handover means the day the keys are given",
    "handover is defined as the day the keys are given",
    "handover shall mean the day the keys are given",
    "handover has the meaning given in the lease",
  ])("reads %j as a definition", (text) => {
    const result = run([said("d-1", text), said("u-1", "handover was late")]);
    expect(pairs(result)).toEqual([["d-1", "u-1"]]);
  });

  it.each([
    ["the defined repair items cost 900", "the claimed repair items cost 1200"],
    ["the repair refers to 90 hours", "the repair took 120 hours"],
    ["the roof was repaired by means of a hoist", "the roof repair was late"],
  ])("does not read %j as a definition", (first, second) => {
    expect(run([said("c-1", first), said("c-2", second)]).candidates).toHaveLength(0);
  });

  it("pairs two definitions of one term", () => {
    const result = run([
      said("d-1", "handover means the day the keys are given"),
      said("d-2", "handover means the day the works end"),
    ]);
    expect(pairs(result)).toEqual([["d-1", "d-2"]]);
  });

  it("does not pair definitions of different terms that share a word", () => {
    const result = run([
      said("d-1", "handover means the day the keys are given"),
      said("d-2", "completion means the day the works end"),
    ]);
    expect(result.candidates).toHaveLength(0);
  });

  it("never pairs two usages", () => {
    const result = run([
      said("d-1", "handover means the day the keys are given"),
      said("u-1", "handover was late"),
      said("u-2", "handover was agreed"),
    ]);
    expect(pairs(result)).toEqual([
      ["d-1", "u-1"],
      ["d-1", "u-2"],
    ]);
    expect(new Set(result.candidates.map((c) => c.id)).size).toBe(2);
  });

  it("counts the claims the cap leaves out", () => {
    const result = run(
      [
        said("d-1", "handover means the day the keys are given"),
        said("u-1", "handover was late"),
        said("u-2", "handover was agreed"),
      ],
      2,
    );
    expect(pairs(result)).toEqual([["d-1", "u-1"]]);
    expect(result.blockOverflowSkipped).toBe(1);
  });

  it("leaves a difference of value for the definition question to settle", () => {
    const result = run([
      said("d-1", "the notice period means the time allowed to reply", {
        subjectIds: ["entity-notice"],
        values: [{ raw: "7 days", normalized: 7, unit: "days" }],
      }),
      said("u-1", "the notice period ran", {
        subjectIds: ["entity-notice"],
        values: [{ raw: "9 days", normalized: 9, unit: "days" }],
      }),
    ]);
    const [candidate] = result.candidates;
    const resolution = resolveCandidate(candidate!, result.normalised);
    expect(resolution.state).toBe("unresolved");
    expect(resolution.reasonCodes).toContain("unresolved:E-DEFINITION-INCOMPATIBLE");
  });
});
