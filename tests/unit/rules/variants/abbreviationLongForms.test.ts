/** The long form written again after its short form was given (ST-6). */
import { describe, expect, it } from "vitest";
import { findAbbreviationVariantIssues } from "../../../../src/rules/variants/abbreviations";
import {
  longFormLabel,
  renderLongForm,
} from "../../../../src/rules/variants/abbreviationLongForms";
import { ABBREVIATIONS_SCANNER, VARIANT_SCANNERS } from "../../../../src/rules/variants";
import { inventedContext } from "../../../helpers/invented";

const KEY = "abbreviation:long:EOT";
const occurrences = (...lines: string[]): string[] => {
  const found: string[] = [];
  ABBREVIATIONS_SCANNER.scanDocument?.(inventedContext(lines), (_node, groupKey, formId) => {
    if (groupKey.startsWith("abbreviation:long:")) found.push(`${groupKey.slice(18)}:${formId}`);
  });
  return found.sort().reverse();
};
const GIVEN = "The contractor asked for an extension of time (EOT) in May.";

describe("long form after its short form", () => {
  it("is grouped with the short form", () => {
    expect(
      occurrences(GIVEN, "The EOT was refused.", "An extension of time was then granted."),
    ).toEqual(["EOT:short", "EOT:long"]);
  });

  it.each([
    ["the short form alone", [GIVEN, "The EOT was refused."]],
    ["the short form never used again", [GIVEN, "The extension of time was refused."]],
    [
      "the long form before it was given",
      ["An extension of time was needed.", GIVEN, "The EOT was refused."],
    ],
    [
      "the place that gives it again",
      [GIVEN, "The EOT was refused.", "The extension of time (EOT) matters."],
    ],
    ["a longer name", [GIVEN, "The EOT was refused.", "The Extension of Time Guide is separate."]],
    ["a name that holds it", [GIVEN, "The EOT was refused.", "See the Model Extension of Time."]],
    [
      "a short form that is part of its long form",
      ["The BRK Model (BRK) was run.", "The BRK is sound.", "The BRK Model was checked."],
    ],
    ["a longer word", [GIVEN, "The EOT was refused.", "The extension of timetables is separate."]],
  ])("says nothing of %s", (_name, lines) => {
    expect(occurrences(...lines)).toEqual([]);
  });

  it("reaches the author as one finding", () => {
    const found = findAbbreviationVariantIssues(
      inventedContext([GIVEN, "The EOT was refused.", "An extension of time was then granted."]),
      VARIANT_SCANNERS,
    );
    expect(found.filter(({ message }) => message.includes("in full"))).toHaveLength(1);
  });

  it("changes the long form and its article exactly", () => {
    expect(renderLongForm("extension of time", KEY, "short")).toBe("EOT");
    expect(renderLongForm("An extension of time", KEY, "short")).toBe("An EOT");
    expect(renderLongForm("a programme analysis", "abbreviation:long:PA", "short")).toBe("a PA");
    expect(renderLongForm("an estimate", "abbreviation:long:EST", "short")).toBe("an EST");
  });

  it("leaves to the author what it cannot know", () => {
    // "An RFI" or "a RAM": the letters or the word.
    expect(
      renderLongForm("a request for information", "abbreviation:long:RFI", "short"),
    ).toBeNull();
    expect(renderLongForm("EOT", KEY, "long")).toBeNull();
  });

  it("is named by its short form", () => {
    expect(longFormLabel(KEY)).toBe("“EOT” and its long form");
    expect(longFormLabel("abbreviation:EOT")).toBeNull();
  });
});
