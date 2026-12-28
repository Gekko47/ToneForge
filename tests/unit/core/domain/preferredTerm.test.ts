/** Two names settled once are enforced from then on (ST-3). */
import { describe, expect, it } from "vitest";
import { twoNames } from "../../../../src/analysis/consistency/presentation/twoNames";
import { preferredTermPatch } from "../../../../src/core/domain/preferredTerm";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import { applyProfilePatch } from "../../../../src/core/domain/StyleProfileVariants";
import { findTerminologyIssues } from "../../../../src/rules/language";

const EMPTY = createEmptyProfile("Terms");
const TEXT = "The Quay Wall moved. The quay wall was repaired. The Harbour Wall held.";

describe("two names for one thing", () => {
  const subject = { kind: "entity" as const, name: "Quay Wall", aliases: ["the Harbour Wall"] };

  it("reads each name as its statement writes it", () => {
    expect(
      twoNames(subject, "The quay wall moved.", "We inspected the Harbour Wall in May."),
    ).toEqual(["quay wall", "Harbour Wall"]);
  });

  it.each([
    ["one statement uses neither", "It moved.", "The Harbour Wall held."],
    ["both use the same name", "The Quay Wall moved.", "The Quay Wall held."],
  ])("says nothing when %s", (_name, left, right) => {
    expect(twoNames(subject, left, right)).toBeNull();
  });

  it("does not take a short name for another name", () => {
    const company = { kind: "entity" as const, name: "Brell Marine Limited", aliases: ["Brell"] };
    expect(twoNames(company, "Brell Marine Limited paid.", "Brell paid late.")).toBeNull();
  });
});

describe("a preferred term", () => {
  const settled = applyProfilePatch(EMPTY, preferredTermPatch("Quay Wall", "Harbour Wall"));

  it("is one valid term, and the next review enforces it", () => {
    expect(StyleProfileSchema.parse(settled).language.terminology).toHaveLength(1);
    const found = findTerminologyIssues({ text: TEXT, rules: settled.language });
    expect(found.map(({ actual, expected }) => [actual, expected])).toEqual([
      ["Quay Wall", "Harbour Wall"],
      ["quay wall", "Harbour Wall"],
    ]);
  });

  it("is replaced, not joined, by a change of mind", () => {
    const back = applyProfilePatch(settled, preferredTermPatch("Harbour Wall", "Quay Wall"));
    expect(back.language.terminology.map(({ source }) => source)).toEqual(["Harbour Wall"]);
  });

  it("leaves other terms alone", () => {
    const both = applyProfilePatch(settled, preferredTermPatch("bund", "embankment"));
    expect(both.language.terminology.map(({ source }) => source)).toEqual(["Quay Wall", "bund"]);
  });
});
