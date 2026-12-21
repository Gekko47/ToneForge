import { describe, expect, it } from "vitest";
import {
  collectVariantTally,
  roundTripCheck,
  TYPOGRAPHY_ADAPTER,
  VARIANT_ADAPTERS,
  VARIANT_SCANNERS,
} from "../../../../src/rules/variants";
import { findTypographyVariantIssues } from "../../../../src/rules/variants/typographyVariants";
import { VARIANT_RULES } from "../../../../src/analysis/deterministic/rules/variantRules";
import { ruleByCategory } from "../../../../src/analysis/deterministic/ruleRegistry";
import { DOCUMENT_ONLY_RULE_IDS } from "../../../../src/analysis/deterministic/documentOnlyPolicy";
import { DETERMINISTIC_REPORTED_ONLY_CATEGORIES } from "../../../../src/changes/deterministicChanges";
import { FINDING_LABELS } from "../../../../src/taskpane/findingLabels";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import type { StyleProfileVariants } from "../../../../src/core/domain/StyleProfileVariants";
import { expectWithinBudget, measureMedian, perfGuardsSkipped } from "../../../helpers/perfBudget";
import { buildSyntheticDocument } from "../../../helpers/syntheticDocument";
import { makeNode, makeRuleContext } from "./fixtures";

function profileWith(typography?: Record<string, unknown>, variants?: StyleProfileVariants) {
  const base = createEmptyProfile("Typography variants");
  return StyleProfileSchema.parse({
    ...base,
    ...(typography === undefined ? {} : { typography: { ...base.typography, ...typography } }),
    ...(variants === undefined ? {} : { variants }),
  });
}

function run(
  text: string,
  options: { typography?: Record<string, unknown>; variants?: StyleProfileVariants } = {},
) {
  const ruleContext = makeRuleContext({
    nodes: [makeNode(text, 0)],
    profile: profileWith(options.typography, options.variants),
  });
  return findTypographyVariantIssues(ruleContext, [TYPOGRAPHY_ADAPTER.scanner]);
}

describe("typography mixing", () => {
  it("skips policy-owned quote, apostrophe and ellipsis findings but still counts forms", () => {
    expect(run('He said "yes" and \u201cno\u201d.')).toEqual([]);
    expect(run("Wait... then wait . . . and wait \u2026")).toEqual([]);

    const ruleContext = makeRuleContext({
      nodes: [makeNode('He said "yes" and \u201cno\u201d.', 0)],
      profile: profileWith(),
    });
    const tally = collectVariantTally(ruleContext, [TYPOGRAPHY_ADAPTER.scanner]);
    const quotes = tally.groups.find((group) => group.groupKey === "typography:double-quotes");
    expect(quotes?.forms.map((form) => [form.formId, form.count])).toEqual([
      ["straight", 2],
      ["curly", 2],
    ]);
    expect(quotes?.exemptCount).toBe(0);
  });

  it("reports minority single or double outer quotation marks", () => {
    const mixed = run('He said "one" and "two" and \u2018three\u2019.');
    const outer = mixed.filter(
      (finding) => finding.deterministic?.groupKey === "typography:outer-quotes",
    );
    expect(outer).toHaveLength(1);
    expect(outer[0]?.actual).toBe("\u2018");
    expect(outer[0]?.deterministic?.classification).toBe("internal_inconsistency");
    expect(outer[0]?.deterministic?.correctionAvailable).toBe(false);
    expect(run('He said "one" and "two".')).toEqual([]);
  });

  it("reports minority dash forms and excludes numeric ranges and hyphenated compounds", () => {
    const findings = run("The plan - approved - stands \u2014 and 10\u201320 is a range.");
    const dash = findings.filter(
      (finding) => finding.deterministic?.groupKey === "typography:dash-role",
    );
    expect(dash).toHaveLength(1);
    expect(dash[0]?.actual).toBe("\u2014");
    expect(dash[0]?.expected).toBe("-");
    expect(run("A - b - c in a well-known report.")).toEqual([]);
    expect(run("The range is 10\u201320 and 30 - 40 is not a range.")).toEqual([]);
  });

  it("reports spaced versus unspaced em dashes", () => {
    const findings = run("word\u2014word and more\u2014words and final \u2014 spaced.");
    const spacing = findings.filter(
      (finding) => finding.deterministic?.groupKey === "typography:em-dash-spacing",
    );
    expect(spacing).toHaveLength(1);
    expect(spacing[0]?.actual).toBe(" \u2014 ");
    expect(spacing[0]?.expected).toBe("\u2014");
    expect(run("word\u2014word and more\u2014words.")).toEqual([]);
  });

  it("exempts code-like, URL and quoted spans from mixing", () => {
    const ruleContext = makeRuleContext({
      nodes: [
        makeNode('He said "a \u2014 b" and `c \u2014 d` and https://example.com/a\u2014b.', 0),
      ],
      profile: profileWith(),
    });
    const tally = collectVariantTally(ruleContext, [TYPOGRAPHY_ADAPTER.scanner]);
    expect(tally.exemptCount).toBeGreaterThan(0);
    expect(
      tally.groups
        .filter((group) => group.groupKey === "typography:em-dash-spacing")
        .flatMap((group) => group.occurrences),
    ).toEqual([]);
    expect(findTypographyVariantIssues(ruleContext, [TYPOGRAPHY_ADAPTER.scanner])).toEqual([]);
  });

  it("renders exact typography targets and keeps outer quotes manual", () => {
    const occurrenceIn = (text: string, groupKey: string, formId: string) => {
      const ruleContext = makeRuleContext({ nodes: [makeNode(text, 0)] });
      const tally = collectVariantTally(ruleContext, [TYPOGRAPHY_ADAPTER.scanner]);
      const group = tally.groups.find((candidate) => candidate.groupKey === groupKey);
      const occurrence = group?.occurrences.find((candidate) => candidate.formId === formId);
      if (occurrence === undefined) throw new Error(`missing ${groupKey}/${formId} in "${text}"`);
      return occurrence;
    };
    const problems = roundTripCheck(TYPOGRAPHY_ADAPTER, [
      {
        text: '"Quoted"',
        occurrence: occurrenceIn('"Quoted"', "typography:double-quotes", "straight"),
        targetFormId: "curly",
      },
      {
        text: "don't",
        occurrence: occurrenceIn("don't", "typography:apostrophes", "straight"),
        targetFormId: "curly",
      },
      {
        text: "Wait...",
        occurrence: occurrenceIn("Wait...", "typography:ellipsis", "three-dots"),
        targetFormId: "ellipsis",
      },
      {
        text: "a - b",
        occurrence: occurrenceIn("a - b", "typography:dash-role", "hyphen"),
        targetFormId: "em-dash",
      },
      {
        text: "a\u2014b",
        occurrence: occurrenceIn("a\u2014b", "typography:em-dash-spacing", "unspaced"),
        targetFormId: "spaced",
      },
      {
        text: 'He said "hello".',
        occurrence: occurrenceIn('He said "hello".', "typography:outer-quotes", "double"),
        targetFormId: "single",
        expectManual: true,
      },
    ]);
    expect(problems).toEqual([]);
  });
});

describe("typography variant rule registration", () => {
  it("registers the rule, adapter, profile paths and labels", () => {
    const rule = VARIANT_RULES.find((candidate) => candidate.id === "language/variantTypography");
    expect(rule).toBeDefined();
    expect(rule).toMatchObject({
      group: "language",
      scope: "text",
      category: "language.variant.typography",
      requiresProfile: false,
      classification: "internal_inconsistency",
      correctable: false,
      profilePaths: ["typography.doubleQuotes", "typography.apostrophes", "typography.ellipsis"],
    });
    expect(ruleByCategory("language.variant.typography")?.id).toBe("language/variantTypography");
    expect(VARIANT_ADAPTERS.some((adapter) => adapter.family === "typography")).toBe(true);
    expect(VARIANT_SCANNERS).toContain(TYPOGRAPHY_ADAPTER.scanner);
    expect(DOCUMENT_ONLY_RULE_IDS).toContain("language/variantTypography");
    expect(DETERMINISTIC_REPORTED_ONLY_CATEGORIES.has("language.variant.typography")).toBe(true);
    expect(
      FINDING_LABELS["language/variantTypography"]?.categories?.["language.variant.typography"],
    ).toBeDefined();
  });
});

describe("typography variant rule performance", () => {
  it("stays within the per-rule budget on the 50,000-word fixture", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[typography-variant-perf] skipped (TF_PERF=skip): no measurement was recorded");
      return;
    }
    const synthetic = buildSyntheticDocument({ words: 50_000, seed: 1 });
    const ruleContext = makeRuleContext({
      nodes: synthetic.nodes,
      fullText: synthetic.analysisText,
      profile: profileWith(),
    });
    const first = findTypographyVariantIssues(ruleContext, VARIANT_SCANNERS);
    expect(Array.isArray(first)).toBe(true);
    const medianMs = await measureMedian(() => {
      findTypographyVariantIssues(
        makeRuleContext({
          nodes: synthetic.nodes,
          fullText: synthetic.analysisText,
          profile: profileWith(),
        }),
        [TYPOGRAPHY_ADAPTER.scanner],
      );
    });
    console.warn(
      `[typography-variant-perf] typography rule median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`,
    );
    expectWithinBudget(medianMs, 30, 2, "typography variant rule");
  }, 60_000);
});
