/** A governance rule decides what the review offers, and apply agrees (ADR-0180). */
import { describe, expect, it, vi } from "vitest";
import { runDeterministicReview } from "../../../../src/analysis/deterministic/deterministicReviewEngine";
import {
  createGovernanceProfile,
  GovernanceProfileSchema,
  type GovernanceRule,
} from "../../../../src/core/domain/GovernanceProfile";
import { resolveResolvedPolicy } from "../../../../src/core/domain/ResolvedPolicy";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import { applyReportFindings, NOTHING_TO_CHANGE } from "../../../../src/reformat/findingApply";
import { applyStyleResolution } from "../../../../src/reformat/styleResolutionApply";
import type { ApplyReviewedPlanOptions } from "../../../../src/reformat/orchestrator";
import { validatePlanBeforeApply } from "../../../../src/word/revisionAdapter";
import { makeNode, makeRuleContext } from "../../rules/variants/fixtures";

const mocks = vi.hoisted(() => ({ apply: vi.fn() }));
vi.mock("../../../../src/reformat/orchestrator", () => ({ applyReviewedPlan: mocks.apply }));

async function review(text: string, rule: Partial<GovernanceRule> | null) {
  const base = createEmptyProfile("House");
  const profile = StyleProfileSchema.parse({
    ...base,
    typography: { ...base.typography, doubleQuotes: "curly" },
  });
  const governance = GovernanceProfileSchema.parse({
    ...createGovernanceProfile(profile),
    rules:
      rule === null
        ? []
        : [
            {
              id: "00000000-0000-4000-8000-000000000009",
              description: "Ask first",
              scope: "typography",
              source: "typography",
              severity: "advisory",
              autoFix: false,
              ...rule,
            },
          ],
  });
  const nodes = [makeNode(text, 0)];
  const { context } = makeRuleContext({ nodes, profile });
  const report = await runDeterministicReview({
    context,
    resolvedPolicy: resolveResolvedPolicy(profile, governance),
  });
  // Apply as the real gate would judge it.
  mocks.apply.mockImplementation((sent: ApplyReviewedPlanOptions) => {
    const problems = validatePlanBeforeApply(
      sent.plan,
      false,
      nodes,
      sent.currentGovernancePolicyRevision,
      sent.governanceProfile,
    );
    return Promise.resolve({
      applied: problems.length === 0,
      verified: problems.length === 0,
      verificationError: problems.join(" "),
      results: sent.plan.changes.map(() => ({ applied: true })),
    });
  });
  const space = report.findings.find((entry) => entry.category === "typography.whitespace")!;
  return { report, governance, space };
}

describe("a governance rule for typography", () => {
  const TEXT = "The work  is complete.";

  it("reports without a fix when auto-fix is off, and apply writes nothing", async () => {
    const { report, governance, space } = await review(TEXT, {});

    expect(space.deterministic).toMatchObject({ correctionAvailable: false });
    expect(space.deterministic?.correctionReason).toContain("“Ask first”");
    expect(space.deterministic?.safeBatchKey).toBeUndefined();
    const outcome = await applyReportFindings({ report, governance, findingIds: [space.id] });
    expect(outcome.refusal).toBe(NOTHING_TO_CHANGE);
    expect(mocks.apply).not.toHaveBeenCalled();
  });

  it.each([null, { autoFix: true }, { autoFix: true, severity: "mandatory" as const }])(
    "keeps the fix, and pressing it is the approval, under %o",
    async (rule) => {
      const { report, governance, space } = await review(TEXT, rule);

      expect(space.deterministic?.correctionAvailable).toBe(true);
      const outcome = await applyReportFindings({ report, governance, findingIds: [space.id] });
      expect(outcome).toMatchObject({ verified: true, refusal: null });
    },
  );

  it("keeps a mandatory fix out of any batch", async () => {
    const { space } = await review(TEXT, { autoFix: true, severity: "mandatory" });
    expect(space.deterministic?.safeBatchKey).toBeUndefined();
  });

  it("covers the document-wide typography checks too", async () => {
    const dots = "Wait... then… stop... now.";
    const open = await review(dots, null);
    const group = open.report.variantGroups.find((entry) => entry.family === "typography")!;
    const choice = group.resolutions.find((option) => option.available && option.changeCount > 0)!;

    const held = await review(dots, {});
    const heldGroup = held.report.variantGroups.find((entry) => entry.groupKey === group.groupKey)!;
    const heldChoice = heldGroup.resolutions.find((option) => option.id === choice.id)!;
    expect(heldChoice.available).toBe(false);
    expect(heldChoice.unavailableReason).toContain("“Ask first”");
    expect(heldGroup.safeOneClick).toBe(false);
    const request = { groupKey: group.groupKey, optionId: choice.id };
    await applyStyleResolution({ ...request, report: held.report, governance: held.governance });
    expect(mocks.apply).not.toHaveBeenCalled();
  });
});
