import { describe, expect, it } from "vitest";
import type { VariantFamilyAdapter } from "../../../../src/rules/variants/adapter";
import { buildVariantReport } from "../../../../src/analysis/deterministic/variantReport";
import { runDeterministicReview } from "../../../../src/analysis/deterministic/deterministicReviewEngine";
import { DeterministicReviewReportSchema } from "../../../../src/analysis/deterministic/contracts";
import { literalScanner, makeNode, makeRuleContext } from "../../rules/variants/fixtures";

const SCANNER = literalScanner("spelling", "spelling:organization", [
  ["organization", "organization"],
  ["organisation", "organisation"],
]);

function adapter(overrides: Partial<VariantFamilyAdapter> = {}): VariantFamilyAdapter {
  return {
    family: "spelling",
    scanner: SCANNER,
    exactRender: true,
    profileExpectation: () => ({ mode: "single", formId: "organization" }),
    render: (_occurrence, targetFormId) => ({ text: targetFormId, exact: true }),
    formLabel: (formId) => (formId === "organization" ? "US" : "UK"),
    groupLabel: () => "Spelling",
    ...overrides,
  };
}

describe("buildVariantReport", () => {
  it("returns no groups and zero coverage when no adapter is registered", () => {
    const node = makeNode("organization organisation", 0);
    const ruleContext = makeRuleContext({ nodes: [node] });
    const report = buildVariantReport(ruleContext, [], []);
    expect(report.variantGroups).toEqual([]);
    expect(report.coverage).toEqual({
      nonExemptCount: 0,
      exemptCount: 0,
      unsupportedCount: 0,
      exemptionCounts: {},
    });
  });

  it("summarises the shared tally with the resolved policy", () => {
    const text = "organization organisation organisation";
    const node = makeNode(text, 0);
    const ruleContext = makeRuleContext({ nodes: [node] });
    const report = buildVariantReport(ruleContext, [], [adapter()]);
    expect(report.variantGroups).toHaveLength(1);
    const group = report.variantGroups[0]!;
    expect(group.groupKey).toBe("spelling:organization");
    expect(group.label).toBe("Spelling");
    expect(group.status).toBe("profile_conflict");
    expect(group.profileExpectation).toEqual({ mode: "single", formId: "organization" });
    expect(group.forms.map((form) => [form.label, form.count])).toEqual([
      ["UK", 2],
      ["US", 1],
    ]);
    expect(report.coverage.nonExemptCount).toBe(3);
    expect(report.coverage.exemptCount).toBe(0);
  });

  it("passes adapter configured exceptions into the tally", () => {
    const text = "organization organisation";
    const node = makeNode(text, 0);
    const ruleContext = makeRuleContext({ nodes: [node] });
    const report = buildVariantReport(
      ruleContext,
      [],
      [adapter({ configuredExceptions: () => ["organization"] })],
    );
    expect(report.coverage.nonExemptCount).toBe(1);
    expect(report.coverage.exemptCount).toBe(1);
    expect(report.coverage.exemptionCounts.configuredException).toBe(1);
  });

  it("attaches variantGroups to the deterministic report and defaults old reports to empty", async () => {
    const node = makeNode("A test -- here.", 0);
    const ruleContext = makeRuleContext({ nodes: [node] });
    const report = await runDeterministicReview({ context: ruleContext.context });
    expect(report.variantGroups).toEqual([]);

    const empty = await runDeterministicReview({
      context: makeRuleContext({ nodes: [makeNode("   ", 0)] }).context,
    });
    expect(empty.variantGroups).toEqual([]);

    const { variantGroups: _omitted, ...legacy } = report;
    expect(DeterministicReviewReportSchema.parse(legacy).variantGroups).toEqual([]);
  });
});
