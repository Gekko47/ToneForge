/**
 * `language/listPunctuation` — list-item consistency (A10).
 *
 * A document-consistency vote rather than a house standard: the majority
 * convention across the acquired list items is the standard, and an item that
 * deviates is reported. Nothing is rewritten, and a tie is silent because with
 * no majority there is no standard to compare against.
 */

import { describe, expect, it } from "vitest";

import { findListPunctuationIssues } from "../../../src/rules/language";
import { LanguageConventionProfileSchema } from "../../../src/core/domain/StyleProfile";
import type { LanguageConventionProfile } from "../../../src/core/domain/StyleProfile";
import type { Finding } from "../../../src/core/domain/Finding";

const CATEGORY = "language.listPunctuation";

function profile(lists: boolean): LanguageConventionProfile {
  return LanguageConventionProfileSchema.parse({ lists });
}

function listFindings(text: string, listItems: readonly string[], lists = true): Finding[] {
  return findListPunctuationIssues({ text, rules: profile(lists), listItems }).filter(
    (finding) => finding.category === CATEGORY,
  );
}

describe("a house that has asked for list consistency", () => {
  it("reports the item that starts in lower case against a capitalised majority", () => {
    const findings = listFindings("Apples\nBananas\ncherries", ["Apples", "Bananas", "cherries"]);

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      actual: "cherries",
      deterministic: { profilePath: "language.lists", correctionAvailable: false },
    });
    expect(findings[0]?.deterministic?.correctionReason).toBeTruthy();
  });

  it("reports the item with no end punctuation against a punctuated majority", () => {
    const findings = listFindings("Apples.\nBananas.\ncherries", [
      "Apples.",
      "Bananas.",
      "cherries",
    ]);

    expect(findings.map((finding) => finding.actual)).toEqual(["cherries", "cherries"]);
    expect(findings.map((finding) => finding.message)).toEqual([
      expect.stringMatching(/lower case/),
      expect.stringMatching(/no end punctuation/),
    ]);
  });

  it("stays silent on a dimension the items already agree about", () => {
    const findings = listFindings("Apples.\nBananas.\nCherries.", [
      "Apples.",
      "Bananas.",
      "Cherries.",
    ]);

    expect(findings).toEqual([]);
  });

  it("stays silent when there is no majority", () => {
    // Two capitalised and two lower-case items: no standard to compare against.
    const findings = listFindings("Apples\nBananas\ncherries\ndates", [
      "Apples",
      "Bananas",
      "cherries",
      "dates",
    ]);

    expect(findings.filter((finding) => /capital/.test(finding.message))).toEqual([]);
  });

  it("says nothing when the house has not turned the check on", () => {
    expect(
      listFindings("Apples\nBananas\ncherries", ["Apples", "Bananas", "cherries"], false),
    ).toEqual([]);
  });

  it("says nothing with fewer than two located list items", () => {
    expect(listFindings("Apples", ["Apples"])).toEqual([]);
    expect(listFindings("No list here.", ["Apples", "Bananas"])).toEqual([]);
  });
});

describe("the setting is wired end to end", () => {
  it("is a category the registered rule emits, reported only", async () => {
    const { DETERMINISTIC_RULES } =
      await import("../../../src/analysis/deterministic/ruleRegistry");
    const { DETERMINISTIC_REPORTED_ONLY_CATEGORIES, DETERMINISTIC_CORRECTABLE_CATEGORIES } =
      await import("../../../src/changes/deterministicChanges");

    const rule = DETERMINISTIC_RULES.find((entry) => entry.id === "language/listPunctuation");
    expect(rule?.emits).toContain(CATEGORY);
    expect(DETERMINISTIC_REPORTED_ONLY_CATEGORIES.has(CATEGORY)).toBe(true);
    expect(DETERMINISTIC_CORRECTABLE_CATEGORIES.has(CATEGORY)).toBe(false);
  });
});
