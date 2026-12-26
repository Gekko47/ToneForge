/**
 * The review must not offer a fix the apply gate always refuses, and the two
 * must agree on which fixes those are (ADR-0179).
 */
import { describe, expect, it } from "vitest";
import { runDeterministicReview } from "../../../../src/analysis/deterministic/deterministicReviewEngine";
import type { DeterministicFinding } from "../../../../src/analysis/deterministic/contracts";
import { planChanges } from "../../../../src/changes/planner";
import { validatePlanBeforeApply } from "../../../../src/word/revisionAdapter";
import { makeNode, makeRuleContext } from "../../rules/variants/fixtures";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";

async function review(text: string, language: Record<string, unknown>) {
  const base = createEmptyProfile("Refusals");
  const profile = StyleProfileSchema.parse({
    ...base,
    language: { ...base.language, ...language },
  });
  const nodes = [makeNode(text, 0)];
  const { context } = makeRuleContext({ nodes, profile });
  const report = await runDeterministicReview({ context });
  return { report, nodes };
}

const offered = (finding: DeterministicFinding | undefined) =>
  finding?.deterministic?.correctionAvailable === true;

/** What apply says about one finding's change, as if the review had offered it. */
function refusal(
  finding: DeterministicFinding,
  nodes: Parameters<typeof makeRuleContext>[0]["nodes"],
) {
  const plan = planChanges({
    findings: [
      { ...finding, deterministic: { ...finding.deterministic!, correctionAvailable: true } },
    ],
    docHash: "hash",
    baseDocId: "doc",
    currentDocHash: "hash",
  });
  return validatePlanBeforeApply(plan, false, nodes).join(" ");
}

describe("fixes the apply gate would refuse", () => {
  it.each([
    [
      "an ISO date",
      "Signed on 2026-03-05.",
      { dates: { formats: [{ id: "dmy", format: "DD/MM/YYYY", preferred: true }] } },
      "language.date.format",
      "“2026-03-05”",
    ],
    [
      "a banned acronym",
      "Reply ASAP please.",
      { bannedTerms: ["ASAP"] },
      "language.terminology.banned",
      "“ASAP”",
    ],
  ])("reports %s without offering a fix", async (_name, text, language, category, named) => {
    const { report, nodes } = await review(text, language);
    const finding = report.findings.find((entry) => entry.category === category)!;

    expect(offered(finding)).toBe(false);
    expect(finding.deterministic?.correctionReason).toContain(named);
    expect(refusal(finding, nodes)).toContain("would remove preserved content");
  });

  it("still offers the ones it accepts", async () => {
    const { report, nodes } = await review("This is very good on 31/05/2026.", {
      bannedTerms: ["very"],
      dates: { formats: [{ id: "year-first", format: "YYYY-MM-DD", preferred: true }] },
    });

    ["language.terminology.banned", "language.date.format"].forEach((category) => {
      const finding = report.findings.find((entry) => entry.category === category)!;
      expect(offered(finding)).toBe(true);
      expect(refusal(finding, nodes)).toBe("");
    });
  });

  it("reports an ISO date once", async () => {
    const { report } = await review("Signed on 2026-03-05.", {
      numbers: { rangeStyle: "enDash" },
      dates: { formats: [{ id: "dmy", format: "DD/MM/YYYY", preferred: true }] },
    });

    expect(report.findings.map((entry) => entry.category)).toEqual(["language.date.format"]);
  });
});
