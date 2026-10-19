/**
 * The finding label audit.
 *
 * The findings page names a group from a declared table rather than from the
 * category string, so a wrong name is now a *missing entry* rather than a
 * derivation nobody looked at. That makes it checkable, and this file is the
 * check: every registered rule and every category a rule can emit must have a
 * name, and no entry may name a rule or category that does not exist.
 *
 * The same discipline as the profile-field audit in
 * `tests/unit/analysis/deterministic/profileBehaviour.test.ts`, applied to
 * labels: the list is the input, so an omission from the list has to fail rather
 * than pass silently.
 *
 * Pure: no DOM, no Office. It reads the registry and the label table.
 */

import { describe, expect, it } from "vitest";

import { DETERMINISTIC_RULES } from "../../../src/analysis/deterministic/ruleRegistry";
import {
  FINDING_LABELS,
  detailFor,
  humanise,
  labelFor,
  parentFor,
} from "../../../src/taskpane/findingLabels";

/** Every category any rule can put on a finding. */
function emittedCategories(): string[] {
  return DETERMINISTIC_RULES.flatMap((rule) => rule.emits ?? [rule.category]);
}

describe("every rule the engine can run has a name", () => {
  it("names the rule, or every category it emits", () => {
    /*
     * The load-bearing assertion. A rule is covered either by its own id — the
     * text rules, which stamp their id onto a finding — or by each category it
     * emits, which is the key for the formatting rules, whose findings carry the
     * category as their `ruleId`. A rule covered by id must also name each of its
     * categories, because the finding card is headed by the specific check.
     */
    const uncovered = DETERMINISTIC_RULES.filter((rule) => {
      const categories = rule.emits ?? [rule.category];
      const byId = FINDING_LABELS[rule.id];
      if (byId !== undefined) {
        return !categories.every((category) => byId.categories?.[category] !== undefined);
      }
      return !categories.every((category) => FINDING_LABELS[category] !== undefined);
    }).map((rule) => rule.id);

    expect(uncovered).toEqual([]);
  });

  it("invites no entry for a rule or category that does not exist", () => {
    // The other direction. An entry keyed on a rule that was removed is a name
    // nobody can reach — `houseStyle.capitalization.titleCase` lived here after
    // E7 deleted the rule that produced it.
    const known = new Set([...DETERMINISTIC_RULES.map((rule) => rule.id), ...emittedCategories()]);
    const invented = Object.keys(FINDING_LABELS).filter((key) => !known.has(key));

    expect(invented).toEqual([]);
  });

  it("declares a detail only for a category a rule can emit", () => {
    const known = new Set(emittedCategories());
    const invented = Object.entries(FINDING_LABELS).flatMap(([, label]) =>
      Object.keys(label.categories ?? {}).filter((category) => !known.has(category)),
    );

    expect(invented).toEqual([]);
  });

  it("gives every name and parent real words", () => {
    Object.entries(FINDING_LABELS).forEach(([key, label]) => {
      expect(label.name.trim(), key).toBe(label.name);
      expect(label.name.length, key).toBeGreaterThan(0);
      expect(label.parent.length, key).toBeGreaterThan(0);
      Object.values(label.categories ?? {}).forEach((detail) => {
        expect(detail.trim(), key).toBe(detail);
        expect(detail.length, key).toBeGreaterThan(0);
      });
    });
  });
});

describe("rules that used to share one visible name no longer do", () => {
  it("names the three spacing rules differently", () => {
    /*
     * The defect this table exists to remove. `language.currency.spacing`,
     * `language.unit.spacing` and `language.time.spacing` are three different
     * rules, and all three rendered as "Language – Spacing" — three rows a reader
     * could not tell apart.
     */
    const names = ["language/currency", "language/units", "language/time"].map(
      (key) => labelFor(key).ruleName,
    );

    expect(new Set(names).size).toBe(3);
  });

  it("names the two format checks, the two forbidden checks and the two punctuation checks apart", () => {
    expect(detailFor("language.date.format")).not.toBe(detailFor("language.time.format"));
    expect(detailFor("language.capitalisation.prohibited")).not.toBe(
      detailFor("language.abbreviation.prohibited"),
    );
    expect(detailFor("language.abbreviation.punctuation")).not.toBe(
      detailFor("typography.punctuation"),
    );
  });
});

describe("labelFor names a group from its key", () => {
  it("uses the declared rule name and parent", () => {
    expect(labelFor("language/time")).toEqual({ ruleName: "Time", parent: "Language" });
    expect(labelFor("formatting.pageSetup")).toEqual({
      ruleName: "Page setup",
      parent: "Document formatting",
    });
  });

  it("humanises a key it has never heard of rather than rendering it raw", () => {
    expect(labelFor("language.somethingBlue").ruleName).toBe("Something blue");
    expect(labelFor("a/brandNewRule").ruleName).toBe("Brand new rule");
  });

  it("falls back to the generic parent for an unknown domain", () => {
    expect(parentFor("unknown.something")).toBe("Style");
    expect(parentFor("typography.emDash")).toBe("Typography");
  });
});

describe("humanise", () => {
  it("splits camelCase into words", () => {
    expect(humanise("meridiemCase")).toBe("Meridiem case");
    expect(humanise("delimiterPairing")).toBe("Delimiter pairing");
  });

  it("treats underscores and hyphens as separators", () => {
    expect(humanise("list_punctuation")).toBe("List punctuation");
    expect(humanise("heading-case")).toBe("Heading case");
  });

  it("capitalises a single word without changing its letters", () => {
    expect(humanise("whitespace")).toBe("Whitespace");
  });

  it("returns nothing for nothing, rather than a stray space", () => {
    expect(humanise("")).toBe("");
    expect(humanise("__")).toBe("");
  });
});

describe("detailFor names one finding's own check", () => {
  it("uses the declared detail for the category", () => {
    expect(detailFor("language.time.meridiemCase")).toBe("am/pm case");
    expect(detailFor("language.abbreviation.punctuation")).toBe("Full stops in abbreviations");
  });

  it("falls back to the humanised leaf for a category with no detail", () => {
    expect(detailFor("language.somethingBlue")).toBe("Something blue");
  });
});
