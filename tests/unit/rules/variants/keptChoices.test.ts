/** A choice made on a finding is kept in the profile, and the next review follows it (ST-11, ST-12). */
import { describe, expect, it } from "vitest";
import { applyProfilePatch } from "../../../../src/core/domain/StyleProfileVariants";
import { createEmptyProfile, type StyleProfile } from "../../../../src/core/domain/StyleProfile";
import {
  buildResolution,
  collectVariantTally,
  summariseGroups,
  VARIANT_ADAPTERS,
  VARIANT_SCANNERS,
} from "../../../../src/rules/variants";
import { findCapitalisationIssues } from "../../../../src/rules/language";
import { findDateIssues } from "../../../../src/rules/dates";
import { makeNode, makeRuleContext } from "./fixtures";

const EMPTY = createEmptyProfile("Kept choices");

function review(text: string, profile: StyleProfile = EMPTY) {
  const context = makeRuleContext({ nodes: [makeNode(text, 0)], profile });
  const tally = collectVariantTally(context, VARIANT_SCANNERS);
  const summaries = summariseGroups(tally, VARIANT_ADAPTERS, context.policy);
  return {
    group: (key: string) => {
      const found = summaries.find(({ groupKey }) => groupKey === key);
      if (found === undefined) throw new Error(`No group ${key}`);
      return found;
    },
    occurrences: tally.occurrences,
  };
}

const ROLE =
  "We met the Project Manager. Then the Project Manager wrote. Later the project manager left.";
const BOARD =
  "We told the Board. Then the board met. Later the board agreed, and we saw the board leave.";
const EXPANDED =
  "An extension of time (EOT) was asked for. The extension of time (EOT) was late. An extension of time claim (EOT) followed.";
const LATIN = "Use steel, e.g. bars. Use piles, e.g. bored ones. Use timber, eg planks.";

describe("one press on a finding about capitals", () => {
  it.each([
    [ROLE, "capitalisation:phrase:project manager", "title", ["Project Manager"]],
    [
      ROLE,
      "capitalisation:phrase:project manager",
      "lower",
      ["project manager", "project manager"],
    ],
    [BOARD, "capitalisation:recurring:board", "lower", ["board"]],
  ])("%s to %s", (text, key, form, written) => {
    const { group, occurrences } = review(text);
    const target = group(key);
    const optionId = target.dominant === form ? "follow_document" : `adopt_form:${form}`;
    const { findings, manual } = buildResolution(target, optionId, occurrences);
    expect(findings.map(({ expected }) => expected)).toEqual(written);
    expect(manual).toEqual([]);
  });
});

describe("a choice kept in the profile", () => {
  it.each([
    [ROLE, "capitalisation:phrase:project manager", "title"],
    [BOARD, "capitalisation:recurring:board", "lower"],
    [EXPANDED, "abbreviation:expansion:EOT", "extension of time"],
    [LATIN, "abbreviation:dots:eg", "dotted"],
  ])("%s", (text, key, form) => {
    const before = review(text);
    const patch = buildResolution(
      before.group(key),
      "update_profile",
      before.occurrences,
    ).profilePatch;
    expect(patch).toBeDefined();
    if (patch === undefined) return;
    const after = review(text, applyProfilePatch(EMPTY, patch));
    expect(after.group(key).profileExpectation).toEqual({ mode: "single", formId: form });
  });

  it("makes the dates follow the shape most of them have", () => {
    const text = "It began on 2026-12-25, moved to 2026-12-26 and ended on 25 December 2026.";
    const { group, occurrences } = review(text);
    const patch = buildResolution(group("numbers:date"), "update_profile", occurrences);
    if (patch.profilePatch === undefined) throw new Error("No choice to keep");
    const rules = applyProfilePatch(EMPTY, patch.profilePatch).language;
    expect(findDateIssues({ text, rules }).map(({ actual }) => actual)).toEqual([
      "25 December 2026",
    ]);
  });

  it("is added to the words already there, once", () => {
    const add = (profile: StyleProfile, list: string, value: string) =>
      applyProfilePatch(profile, {
        path: ["language", "capitalisation", list],
        value,
        add: true,
      });
    const both = add(add(EMPTY, "properNouns", "Employer"), "properNouns", "Project Manager");
    expect(both.language.capitalisation.properNouns).toEqual(["Employer", "Project Manager"]);
    expect(add(both, "properNouns", "Employer").language.capitalisation.properNouns).toHaveLength(
      2,
    );
    // A change of mind moves the word; it is never on both lists.
    const changed = add(both, "prohibitedCapitalised", "employer").language.capitalisation;
    expect(changed.properNouns).toEqual(["Project Manager"]);
    expect(changed.prohibitedCapitalised).toEqual(["employer"]);
    expect(EMPTY.language.capitalisation.properNouns).toEqual([]);
  });

  it("does not take the capital off a longer name", () => {
    const rules = applyProfilePatch(EMPTY, {
      path: ["language", "capitalisation", "prohibitedCapitalised"],
      value: "engineer",
      add: true,
    }).language;
    const text =
      "We asked the Engineer. The Harbour Engineer replied. We saw the Engineer Corps. See the Engineer.";
    expect(findCapitalisationIssues({ text, rules }).map(({ range }) => range.start)).toEqual([
      text.indexOf("Engineer"),
      text.lastIndexOf("Engineer"),
    ]);
  });
});
