/**
 * C3 / G4 — a report-only language finding states *why* it offers no correction.
 *
 * The §6.1 matrix listed nine language categories that can carry
 * `correctionAvailable: false`. Before C3 they said nothing about the reason, and
 * the pane fell back to a host-scoped sentence ("cannot safely correct this
 * property in this Word host") — which is a different fact about a different
 * thing. A register shift, an absent code↔symbol mapping and an unresolvable date
 * are not host limitations.
 *
 * This walks one representative input per category and asserts the reason is
 * present and non-empty on every report-only finding.
 */

import { describe, expect, it } from "vitest";

import {
  findAbbreviationIssues,
  findCapitalisationIssues,
  findCurrencyIssues,
  findDateIssues,
  findNumberIssues,
  findTerminologyIssues,
} from "../../../src/rules/language";
import { LanguageConventionProfileSchema } from "../../../src/core/domain/StyleProfile";
import type { Finding } from "../../../src/core/domain/Finding";

function profile(overrides: Record<string, unknown>) {
  return LanguageConventionProfileSchema.parse(overrides);
}

describe("a report-only language finding names why it offers no correction (C3, G4)", () => {
  const cases: readonly [string, readonly Finding[]][] = [
    [
      "language.terminology.missing",
      findTerminologyIssues({
        text: "Nothing here.",
        rules: profile({ requiredTerms: [{ id: "m", source: "mandate", severity: "mandatory" }] }),
      }),
    ],
    [
      "language.number.spelling",
      findNumberIssues({
        text: "It was 5 items.",
        rules: profile({ numbers: { numberWordThreshold: 10 } }),
      }),
    ],
    [
      "language.number.range",
      findNumberIssues({ text: "10-20", rules: profile({ numbers: { rangeStyle: "to" } }) }),
    ],
    [
      "language.currency.representation",
      findCurrencyIssues({
        text: "100 GBP.",
        rules: profile({ currency: { representation: "symbol" } }),
      }),
    ],
    [
      "language.currency.magnitude",
      findCurrencyIssues({
        text: "£4,200,000.",
        rules: profile({ currency: { magnitude: "millions" } }),
      }),
    ],
    [
      "language.date.ambiguous",
      findDateIssues({
        text: "05/03/2026.",
        rules: profile({
          dates: { formats: [{ id: "year-first", format: "%Y-%m-%d", preferred: true }] },
        }),
      }),
    ],
    [
      "language.abbreviation.prohibited",
      findAbbreviationIssues({
        text: "See the Dept.",
        rules: profile({ abbreviations: { prohibitedVariants: ["Dept."] } }),
      }),
    ],
    [
      "language.capitalisation.headingCase",
      findCapitalisationIssues({
        text: "A Report On Things",
        rules: profile({ capitalisation: { headingCase: "sentence" } }),
        styleByStart: new Map([[0, "Heading 1"]]),
      }),
    ],
  ];

  it.each(cases)("states a reason for %s", (_label, findings) => {
    const reportOnly = findings.filter(
      (finding) => finding.deterministic?.correctionAvailable === false,
    );

    expect(reportOnly.length).toBeGreaterThan(0);
    reportOnly.forEach((finding) => {
      const reason = finding.deterministic?.correctionReason;
      expect(typeof reason).toBe("string");
      expect(reason?.length ?? 0).toBeGreaterThan(0);
    });
  });

  it("does not claim a host limitation in any of the reasons", () => {
    // The defect G4 names is host-scoped wording. A reason may mention the host
    // only when the host is the true cause, which none of these is.
    cases.forEach(([, findings]) => {
      findings.forEach((finding) => {
        const reason = finding.deterministic?.correctionReason ?? "";
        expect(reason.toLowerCase()).not.toContain("word host");
        expect(reason.toLowerCase()).not.toContain("this host");
      });
    });
  });
});
