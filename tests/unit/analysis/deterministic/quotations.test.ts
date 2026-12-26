/**
 * The review offers fixes beside a quotation and none inside it, and the apply
 * gate agrees with each offer (ADR-0181).
 */
import { describe, expect, it } from "vitest";
import { runDeterministicReview } from "../../../../src/analysis/deterministic/deterministicReviewEngine";
import {
  documentOnlyPolicy,
  profileFreeRuleFilter,
} from "../../../../src/analysis/deterministic/documentOnlyPolicy";
import { planChanges } from "../../../../src/changes/planner";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import { buildResolution } from "../../../../src/rules/variants/resolutions";
import { validatePlanBeforeApply } from "../../../../src/word/revisionAdapter";
import { makeNode, makeRuleContext } from "../../rules/variants/fixtures";

function setup(text: string, typography: Record<string, unknown> = {}) {
  const base = createEmptyProfile("Quotations");
  const profile = StyleProfileSchema.parse({
    ...base,
    typography: { ...base.typography, normaliseWhitespace: true, ...typography },
    language: { ...base.language, bannedTerms: ["very"] },
  });
  const nodes = [makeNode(text, 0)];
  return { nodes, context: makeRuleContext({ nodes, profile }).context };
}

const gate = (
  findings: Parameters<typeof planChanges>[0]["findings"],
  nodes: ReturnType<typeof setup>["nodes"],
) =>
  validatePlanBeforeApply(
    planChanges({ findings, docHash: "h", baseDocId: "d", currentDocHash: "h" }),
    false,
    nodes,
  ).join(" ");

describe("a paragraph with a quotation", () => {
  const text = "It is very  good: \u201cyes, very  much\u201d is what they said.";

  it("reports and fixes only what is outside the marks", async () => {
    const { context, nodes } = setup(text);
    const { findings } = await runDeterministicReview({ context });
    const own = findings.filter((finding) => !finding.category.includes("Quotes"));

    expect(own.map((finding) => finding.category).sort()).toEqual([
      "language.terminology.banned",
      "typography.whitespace",
    ]);
    own.forEach((finding) => {
      expect(finding.range.end).toBeLessThan(text.indexOf("\u201c"));
      expect(finding.deterministic?.correctionAvailable).toBe(true);
      expect(gate([finding], nodes)).toBe("");
    });
  });

  it("protects single marks, through every paragraph up to the closing one", async () => {
    const texts = [
      "It is very good: \u2018a very fine start.",
      "A very fine middle.",
      "A very fine end.\u2019 It is very true.",
    ];
    const { context: base } = setup("");
    let offset = 0;
    const nodes = texts.map((passage) => {
      const node = makeNode(passage, offset);
      offset += passage.length + 1;
      return node;
    });
    const { context } = makeRuleContext({ nodes, profile: base.profile });
    const { findings } = await runDeterministicReview({ context });
    const banned = findings.filter((f) => f.category === "language.terminology.banned");

    const all = texts.join("\n");
    expect(banned.map((f) => f.range.start)).toEqual([
      all.indexOf("very good"),
      all.indexOf("very true"),
    ]);
    expect(gate(banned, nodes)).toBe("");
  });

  it("restyles the marks themselves", async () => {
    const { context, nodes } = setup(text, { doubleQuotes: "straight" });
    const { findings } = await runDeterministicReview({ context });
    const marks = findings.filter((finding) => finding.category === "typography.doubleQuotes");

    expect(marks).toHaveLength(2);
    expect(gate(marks, nodes)).toBe("");
  });

  it("leaves a quotation's own nested marks out of a document-wide choice", async () => {
    const passage =
      "They said \u201cit was \u2018fine\u2019 then\u201d and a \u2018fair\u2019 deal.";
    const policy = documentOnlyPolicy();
    const nodes = [makeNode(`${passage} It is a \u201cgood\u201d and \u201csafe\u201d one.`, 0)];
    const { context } = makeRuleContext({ nodes, profile: policy.profile });
    const report = await runDeterministicReview({
      context,
      resolvedPolicy: policy,
      ruleFilter: profileFreeRuleFilter,
    });
    const nested = report.variantOccurrences?.filter(
      (hit) => hit.groupKey === "typography:outer-quotes" && hit.readOnly === true,
    );
    expect(nested?.map((hit) => hit.nodeStart)).toEqual([passage.indexOf("\u2018fine")]);

    const group = report.variantGroups.find(
      (entry) => entry.groupKey === "typography:outer-quotes",
    );
    const resolution = buildResolution(group!, "follow_document", report.variantOccurrences ?? []);
    const reasons = resolution.manual
      .filter((entry) => entry.location.documentStart === nested![0]!.documentStart)
      .map((entry) => entry.reason);
    expect(resolution.findings).toEqual([]);
    expect(reasons).toEqual([expect.stringContaining("inside quotation marks")]);
  });
});
