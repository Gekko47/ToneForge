/** Hyphens after a prefix, and a company's "plc". */
import { describe, expect, it } from "vitest";
import { CAPITALISATION_SCANNER } from "../../../../src/rules/variants";
import { SPELLING_SCANNER } from "../../../../src/rules/variants/spelling/findSpellingVariants";
import { inventedContext } from "../../../helpers/invented";
import { findCapitalisationVariantIssues } from "../../../../src/rules/variants/capitalisation";

function spellings(...lines: string[]): string[] {
  const all: string[] = [];
  lines.forEach((line) =>
    SPELLING_SCANNER.scan(line, (groupKey, formId) => {
      if (groupKey.startsWith("spelling:trade:")) {
        all.push(`${groupKey.slice("spelling:trade:".length)}:${formId}`);
      }
    }),
  );
  return all.sort();
}

describe("hyphens after a prefix", () => {
  it.each([
    ["precommissioning", "pre-commissioning"],
    ["preconstruction", "pre-construction"],
    ["preinstallation", "pre-installation"],
    ["preassembled", "pre-assembled"],
    ["premobilisation", "pre-mobilisation"],
    ["pretensioning", "pre-tensioning"],
    ["reinstalled", "re-installed"],
    ["recommissioning", "re-commissioning"],
    ["reassembly", "re-assembly"],
    ["remobilisation", "re-mobilisation"],
    ["reconstruction", "re-construction"],
    ["decommissioning", "de-commissioning"],
    ["demobilisation", "de-mobilisation"],
    ["dewatering", "de-watering"],
    ["postcompletion", "post-completion"],
    ["postconstruction", "post-construction"],
    ["posttensioning", "post-tensioning"],
  ])("pairs %s with %s", (joined, hyphenated) => {
    expect(spellings(`The ${joined} took a week.`, `The ${hyphenated} took a week.`)).toHaveLength(
      2,
    );
  });

  it.each([["re-cover"], ["re-form"], ["re-sign"]])("leaves %s alone", (word) => {
    expect(spellings(`We will ${word} the seats.`, `We will ${word.replace("-", "")}.`)).toEqual(
      [],
    );
  });
});

describe("a company's plc is not the PLC", () => {
  const acronyms = (...lines: string[]) => {
    const all: string[] = [];
    CAPITALISATION_SCANNER.scanDocument?.(inventedContext(lines), (_node, groupKey, formId) => {
      if (groupKey.startsWith("capitalisation:acronym:")) all.push(formId);
    });
    return all.sort();
  };
  const cabinet = "We opened the PLC cabinet and then the PLC door.";

  it.each([
    "We wrote to Marlow Lifts plc about it.",
    "We wrote to Marlow Lifts (Northern) plc about it.",
  ])("stays quiet on %j", (line) => {
    expect(acronyms(cabinet, line)).toEqual([]);
  });

  it.each(["We opened the plc cabinet.", "We opened The plc cabinet."])("finds %j", (line) => {
    expect(acronyms(cabinet, line)).toEqual(["lower", "upper", "upper"]);
  });
});

describe("one term in two orders", () => {
  const asked = (...lines: string[]) =>
    findCapitalisationVariantIssues(inventedContext(lines), [CAPITALISATION_SCANNER])
      .map(({ message }) => message)
      .filter((message) => message.includes("one wording"));
  const pair = "We noted the Survey Date in May.";
  const of = "The form gives a Date of Survey in June.";

  it("asks about the less used order", () => {
    expect(asked(pair, "We agreed the Survey Date again.", of)).toEqual([
      "“Date of Survey” and “Survey Date” both appear. Is one wording meant for both?",
    ]);
  });

  it("asks about the second where each is used once", () => {
    expect(asked(of, pair)).toEqual([
      "“Survey Date” and “Date of Survey” both appear. Is one wording meant for both?",
    ]);
  });

  it.each([
    "The form gives the date of survey in June.",
    "The form gives a Date of Birth in June.",
    "The form gives a Date of Full Survey in June.",
    "The form gives a Date of Survey Report in June.",
    "The form gives the Acme Date of Survey in June.",
  ])("leaves alone: %s", (line) => {
    expect(asked(pair, line)).toEqual([]);
  });

  it("says nothing where only one order is used", () => {
    expect(asked(pair, "We agreed the Survey Date again.")).toEqual([]);
  });
});
