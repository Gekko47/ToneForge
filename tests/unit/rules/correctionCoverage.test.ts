/**
 * C5 / §10.4 — correction coverage, asserted across the real pipeline.
 *
 * The C1–C4, C6 and C7 tests each pin one module. This file runs the scanners,
 * the planner and the pane over the same inputs, so the §10.4 claims are checked
 * as one flow rather than as three separate stories:
 *
 * - every typography finding carries `expected`, and the planner builds it;
 * - the planner produces a change for every correctable finding the engine emits;
 * - every `correctionAvailable: false` finding carries a non-host-scoped reason;
 * - the pane shows that reason rather than a generic sentence; and
 * - the en-dash tight correction actually changes the text.
 *
 * No Office mock and no LLM provider: the scanners are pure, the planner is pure,
 * and the pane's reason is a pure function of the finding.
 */

import { describe, expect, it } from "vitest";

import {
  LanguageConventionProfileSchema,
  TypographyRulesSchema,
} from "../../../src/core/domain/StyleProfile";
import type { TypographyRules } from "../../../src/core/domain/StyleProfile";
import type { Finding } from "../../../src/core/domain/Finding";
import { findLanguageIssues } from "../../../src/rules/language";
import { findTypographyIssues } from "../../../src/rules/typography";
import {
  DETERMINISTIC_CORRECTABLE_CATEGORIES,
  planDeterministicChange,
} from "../../../src/changes/deterministicChanges";
import { unapprovableReason } from "../../../src/taskpane/approvalControls";

const typography = (overrides: Record<string, unknown> = {}): TypographyRules =>
  TypographyRulesSchema.parse(overrides);

describe("every typography finding carries a correction the planner can build (C5, §10.4)", () => {
  const cases: readonly { category: string; text: string; rules: TypographyRules }[] = [
    { category: "typography.emDash", text: "a -- b", rules: typography() },
    {
      category: "typography.enDashSpacing",
      text: "a \u2013 b",
      rules: typography({ enDashSpacing: "tight" }),
    },
    { category: "typography.doubleQuotes", text: 'a "b" c', rules: typography() },
    { category: "typography.singleQuotes", text: "a 'b' c", rules: typography() },
    { category: "typography.apostrophes", text: "it's fine", rules: typography() },
    { category: "typography.decimalSeparator", text: "a 3,5 b", rules: typography() },
    {
      category: "typography.thousandsSeparator",
      text: "a 1,000 b",
      rules: typography({ decimalSeparator: "dot", thousandsSeparator: "space" }),
    },
    { category: "typography.ellipsis", text: "a ... b", rules: typography() },
    { category: "typography.whitespace", text: "a  b", rules: typography() },
    {
      category: "typography.punctuation",
      text: "a/b",
      rules: typography({ slashSpacing: "spaced" }),
    },
  ];

  it.each(cases)(
    "sets a string `expected` and plans a change for %s",
    ({ category, text, rules }) => {
      const findings = findTypographyIssues({ text, rules }).filter(
        (finding) => finding.category === category,
      );

      expect(findings.length).toBeGreaterThan(0);
      findings.forEach((finding) => {
        // C1: the site computes the value, so the planner never re-parses a
        // message — a reworded message used to leave a live Approve that did
        // nothing.
        expect(typeof finding.deterministic?.expected).toBe("string");
        expect(planDeterministicChange(finding).length).toBeGreaterThan(0);
      });
    },
  );
});

describe("the engine and the planner agree on every language finding (C5, §10.4)", () => {
  const rules = LanguageConventionProfileSchema.parse({
    terminology: [{ id: "t", source: "utilise", replacement: "use" }],
    numberWordThreshold: 10,
    currency: { representation: "symbol" },
    dates: { formats: [{ id: "year-first", format: "%Y-%m-%d", preferred: true }] },
  });
  // One correctable finding (the preferred term) and two report-only ones (the
  // code where a symbol is wanted, and the undecidable numeric date).
  const findings = findLanguageIssues({ text: "We utilise it. 100 GBP. 05/03/2026.", rules });

  it("plans a change for every correctable finding it produces", () => {
    const correctable = findings.filter(
      (finding) =>
        finding.deterministic?.correctionAvailable === true &&
        DETERMINISTIC_CORRECTABLE_CATEGORIES.has(finding.category),
    );

    expect(correctable.length).toBeGreaterThan(0);
    correctable.forEach((finding) => {
      expect(planDeterministicChange(finding).length).toBeGreaterThan(0);
    });
  });

  it("states a non-host-scoped reason for every report-only finding", () => {
    const reportOnly = findings.filter(
      (finding) => finding.deterministic?.correctionAvailable === false,
    );

    expect(reportOnly.length).toBeGreaterThan(0);
    reportOnly.forEach((finding) => {
      const reason = finding.deterministic?.correctionReason;
      expect(typeof reason).toBe("string");
      expect((reason ?? "").length).toBeGreaterThan(0);
      // C7, G7: the obstacle is a semantic decision or an absent mapping, never
      // the host.
      expect((reason ?? "").toLowerCase()).not.toContain("host");
      // The pane shows the engine's own reason rather than a generic sentence.
      expect(unapprovableReason(finding)).toBe(reason);
    });
  });
});

describe("the en-dash tight correction changes the text (C5, §10.4)", () => {
  it("spans the spaces it removes, so the plan is not a no-op", () => {
    const text = "a \u2013 b";
    const findings = findTypographyIssues({
      text,
      rules: typography({ enDashSpacing: "tight" }),
    }).filter((finding) => finding.category === "typography.enDashSpacing");

    expect(findings).toHaveLength(1);
    const finding = findings[0] as Finding;
    const plan = planDeterministicChange(finding);
    expect(plan).toHaveLength(1);
    expect(plan[0]?.type).toBe("replaceText");

    // The range covers the dash and its surrounding spaces, so replacing it with
    // the bare dash removes them — the defect (G2) was a range that spanned the
    // dash alone and changed nothing.
    const spanned = text.slice(finding.range.start, finding.range.end);
    expect(spanned.length).toBeGreaterThan("\u2013".length);
    expect(finding.deterministic?.expected).toBe("\u2013");
  });
});
