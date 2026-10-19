/**
 * `language/delimiterPairing` — unclosed quotes and brackets (A8).
 *
 * An odd number of a delimiter in one paragraph means one is unclosed or one too
 * many, and where the missing one belongs is the author's decision, so the
 * finding is report-only. The quote glyph counted follows the typography
 * profile, so the check reads the characters the house actually writes.
 */

import { describe, expect, it } from "vitest";

import { findDelimiterPairingIssues } from "../../../src/rules/language";
import { LanguageConventionProfileSchema } from "../../../src/core/domain/StyleProfile";
import type { LanguageConventionProfile } from "../../../src/core/domain/StyleProfile";
import type { Finding } from "../../../src/core/domain/Finding";

const CATEGORY = "language.delimiterPairing";

function profile(delimiterPairing = true): LanguageConventionProfile {
  return LanguageConventionProfileSchema.parse({ delimiterPairing });
}

function pairings(
  text: string,
  doubleQuoteStyle: "curly" | "straight" = "curly",
  enabled = true,
): Finding[] {
  return findDelimiterPairingIssues({
    text,
    rules: profile(enabled),
    doubleQuoteStyle,
  }).filter((finding) => finding.category === CATEGORY);
}

describe("quote pairing follows the typography profile", () => {
  it("reports an unclosed curly double quote", () => {
    const findings = pairings("She said \u201Chello and goodbye.");

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      category: CATEGORY,
      deterministic: { profilePath: "language.delimiterPairing", correctionAvailable: false },
    });
    expect(findings[0]?.deterministic?.correctionReason).toBeTruthy();
  });

  it("says nothing about a balanced pair of curly quotes", () => {
    expect(pairings("She said \u201Chello\u201D and left.")).toEqual([]);
  });

  it("counts only the straight glyph when the house writes straight quotes", () => {
    // The curly quotes are not delimiters under a straight-quote profile, so
    // they are neither counted nor reported.
    expect(pairings("She said \u201Chello and goodbye.", "straight")).toEqual([]);
    expect(pairings('She said "hello and goodbye.', "straight")).toHaveLength(1);
  });
});

describe("bracket pairing is always counted", () => {
  it("reports an unclosed parenthesis", () => {
    const findings = pairings("See (alpha and beta.");

    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toMatch(/parentheses/);
  });

  it("says nothing about balanced parentheses", () => {
    expect(pairings("See (alpha) and (beta).")).toEqual([]);
  });
});

describe("pairing is judged per paragraph", () => {
  it("reports the paragraph that is unbalanced, not the one that is not", () => {
    const findings = pairings("Balanced \u201Cone\u201D here.\nUnclosed \u201Ctwo here.");

    expect(findings).toHaveLength(1);
    expect(findings[0]?.range.start).toBeGreaterThan(20);
  });
});

describe("the check is on by default, and off is a house decision", () => {
  it("runs when the profile has not said otherwise", () => {
    /*
     * The audit described this check as always on, and the default keeps that:
     * an unclosed delimiter is a defect whatever the house style, so a profile
     * that asked for nothing still gets it.
     */
    expect(LanguageConventionProfileSchema.parse({}).delimiterPairing).toBe(true);
    expect(pairings("She said \u201Chello and goodbye.")).toHaveLength(1);
  });

  it("says nothing at all when the house has switched it off", () => {
    expect(pairings("She said \u201Chello and goodbye.", "curly", false)).toEqual([]);
    expect(pairings("See (alpha and beta.", "curly", false)).toEqual([]);
  });

  it("names its own setting on every finding, so the switch that would silence it is reachable", () => {
    // It used to name `typography.doubleQuotes` — the quote style beside it —
    // because it had no setting of its own. It has one now.
    expect(pairings("See (alpha and beta.")[0]?.deterministic?.profilePath).toBe(
      "language.delimiterPairing",
    );
  });
});

describe("the setting is wired end to end", () => {
  it("reads its own switch and the quote style it pairs", async () => {
    const { DETERMINISTIC_RULES } =
      await import("../../../src/analysis/deterministic/ruleRegistry");
    const rule = DETERMINISTIC_RULES.find((entry) => entry.id === "language/delimiterPairing");

    expect(rule?.profilePaths).toContain("language.delimiterPairing");
    expect(rule?.profilePaths).toContain("typography.doubleQuotes");
  });

  it("is a category the registered rule emits, reported only", async () => {
    const { DETERMINISTIC_RULES } =
      await import("../../../src/analysis/deterministic/ruleRegistry");
    const { DETERMINISTIC_REPORTED_ONLY_CATEGORIES, DETERMINISTIC_CORRECTABLE_CATEGORIES } =
      await import("../../../src/changes/deterministicChanges");

    const rule = DETERMINISTIC_RULES.find((entry) => entry.id === "language/delimiterPairing");
    expect(rule?.emits).toContain(CATEGORY);
    expect(DETERMINISTIC_REPORTED_ONLY_CATEGORIES.has(CATEGORY)).toBe(true);
    expect(DETERMINISTIC_CORRECTABLE_CATEGORIES.has(CATEGORY)).toBe(false);
  });
});
