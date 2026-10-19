/**
 * The findings-by-type projection tests.
 *
 * The projection is pure, so these tests need no Office mock and no React.
 * They pin the ordering, the counts, the icon mapping, and the fallback.
 */

import { describe, expect, it } from "vitest";
import type { Finding } from "../../../src/core/domain/Finding";
import { iconForCategory, projectFindingsByType } from "../../../src/taskpane/findingsByType";

/** Build a minimal finding with the fields the projection reads. */
function finding(overrides: Partial<Finding> & Pick<Finding, "id" | "category">): Finding {
  return {
    kind: "deterministic",
    severity: "warning",
    message: "test finding",
    range: { start: 0, end: 1, unit: "character" },
    ...overrides,
  } as Finding;
}

describe("iconForCategory", () => {
  it("maps typography categories to the styles icon", () => {
    expect(iconForCategory("typography.emDash")).toBe("styles");
  });

  it("maps language categories to the deterministic review icon", () => {
    expect(iconForCategory("language.terminology.preferred")).toBe("deterministicReview");
  });

  it("maps formatting categories to the styles icon", () => {
    expect(iconForCategory("formatting.headingStyle")).toBe("styles");
  });

  it("maps structure categories to the styles icon", () => {
    // `structure.headingHierarchy` since E8; it must not fall through to the
    // generic deterministic-review icon.
    expect(iconForCategory("structure.headingHierarchy")).toBe("styles");
  });

  it("keeps no icon for a category whose rule was removed", () => {
    // `houseStyle.capitalization.titleCase` was merged into `properNouns` under
    // E7. A leftover category is not a type, so it must not keep a bespoke icon.
    expect(iconForCategory("houseStyle.capitalization.titleCase")).toBe("deterministicReview");
  });

  it("falls back to the deterministic review icon for unknown categories", () => {
    expect(iconForCategory("unknown.something")).toBe("deterministicReview");
  });
});

/**
 * The group name — what a row says it is.
 *
 * The category a finding prints is a key: `typography.whitespace`. The heading a
 * reader sees is the rule's name in the profile editor's own words, and the
 * subtext is the part of the profile it belongs to. These tests pin the row, the
 * editor and the pop-over together; the names themselves and the rule that every
 * registered category has one are checked in `findingLabels.test.ts`.
 */
describe("group naming", () => {
  it("names the row from the rule the group is keyed on", () => {
    const groups = projectFindingsByType([
      finding({ id: "a", category: "typography.whitespace", ruleId: "typography/whitespace" }),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]?.ruleName).toBe("Whitespace and spacing");
    expect(groups[0]?.parent).toBe("Typography");
  });

  it("names a language rule after the rule, not its first category", () => {
    const groups = projectFindingsByType([
      finding({
        id: "a",
        category: "language.capitalisation.headingCase",
        ruleId: "language/capitalisation",
      }),
    ]);

    expect(groups[0]?.ruleName).toBe("Capitalisation");
    expect(groups[0]?.parent).toBe("Language");
  });

  it("keeps one name for a rule that emits several categories", () => {
    /*
     * The defect this replaced: the group took its name from whichever finding
     * created the bucket, so a `language/time` group holding only clock-convention
     * findings was titled after a spacing category it did not contain.
     */
    const onlyFormat = projectFindingsByType([
      finding({ id: "a", category: "language.time.format", ruleId: "language/time" }),
    ]);
    const onlySpacing = projectFindingsByType([
      finding({ id: "b", category: "language.time.spacing", ruleId: "language/time" }),
    ]);

    expect(onlyFormat[0]?.ruleName).toBe("Time");
    expect(onlySpacing[0]?.ruleName).toBe("Time");
  });

  it("names a formatting finding after the profile section that owns it", () => {
    const groups = projectFindingsByType([
      finding({ id: "a", category: "formatting.headingStyle" }),
    ]);

    expect(groups[0]?.ruleName).toBe("Heading styles");
    expect(groups[0]?.parent).toBe("Document formatting");
  });

  it("names a structure finding after document structure (E8)", () => {
    const groups = projectFindingsByType([
      finding({ id: "a", category: "structure.headingHierarchy" }),
    ]);

    expect(groups[0]?.ruleName).toBe("Heading levels");
    expect(groups[0]?.parent).toBe("Document structure");
  });

  it("tells two rules that share a leaf apart", () => {
    /*
     * `language.currency.spacing` and `language.time.spacing` both end in
     * `spacing`. Deriving the name from the leaf made both rows read
     * "Language – Spacing", which is a row a reader cannot act on.
     */
    const groups = projectFindingsByType([
      finding({ id: "a", category: "language.currency.spacing", ruleId: "language/currency" }),
      finding({ id: "b", category: "language.time.spacing", ruleId: "language/time" }),
    ]);

    const names = groups.map((group) => group.ruleName);
    expect(new Set(names).size).toBe(2);
    expect(names).not.toContain("Spacing");
  });

  it("always names a row, even for a category it has never heard of", () => {
    const groups = projectFindingsByType([finding({ id: "a", category: "unknown.something" })]);

    expect(groups[0]?.ruleName).toBe("Something");
    expect(groups[0]?.parent).toBe("Style");
  });
});

describe("projectFindingsByType", () => {
  it("returns an empty array for no findings", () => {
    expect(projectFindingsByType([])).toEqual([]);
  });

  it("groups findings by ruleId, not category", () => {
    const findings = [
      finding({ id: "1", category: "typography.emDash", ruleId: "typography/dashes" }),
      finding({ id: "2", category: "typography.enDashSpacing", ruleId: "typography/dashes" }),
    ];

    const groups = projectFindingsByType(findings);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.key).toBe("typography/dashes");
    expect(groups[0]?.count).toBe(2);
    expect(groups[0]?.findings.map((f) => f.id)).toEqual(["1", "2"]);
  });

  it("falls back to category when ruleId is absent", () => {
    const findings = [
      finding({ id: "1", category: "formatting.headingStyle" }),
      finding({ id: "2", category: "formatting.headingStyle" }),
    ];

    const groups = projectFindingsByType(findings);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.key).toBe("formatting.headingStyle");
    expect(groups[0]?.count).toBe(2);
  });

  it("sorts groups by count descending, then label ascending", () => {
    const findings = [
      finding({ id: "1", category: "typography.emDash", ruleId: "a" }),
      finding({ id: "2", category: "language.date", ruleId: "b" }),
      finding({ id: "3", category: "language.number", ruleId: "c" }),
      finding({ id: "4", category: "language.currency", ruleId: "d" }),
    ];

    const groups = projectFindingsByType(findings);
    expect(groups.map((g) => g.key)).toEqual(["d", "b", "c", "a"]);
  });

  it("preserves document order within a group", () => {
    const findings = [
      finding({ id: "1", category: "typography.emDash", ruleId: "a" }),
      finding({ id: "2", category: "typography.emDash", ruleId: "a" }),
      finding({ id: "3", category: "typography.emDash", ruleId: "a" }),
    ];

    const groups = projectFindingsByType(findings);
    expect(groups[0]?.findings.map((f) => f.id)).toEqual(["1", "2", "3"]);
  });

  it("produces one group per ruleId, even with the same category", () => {
    const findings = [
      finding({ id: "1", category: "typography.emDash", ruleId: "typography/emDashSpacing" }),
      finding({ id: "2", category: "typography.emDash", ruleId: "typography/emDashReplacement" }),
    ];

    const groups = projectFindingsByType(findings);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.key).not.toBe(groups[1]?.key);
  });

  it("sets the icon from the category", () => {
    const findings = [finding({ id: "1", category: "language.date", ruleId: "a" })];

    const groups = projectFindingsByType(findings);
    expect(groups[0]?.icon).toBe("deterministicReview");
  });
});
