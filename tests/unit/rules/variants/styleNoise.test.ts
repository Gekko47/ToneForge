/** Quoted short forms, headings that open a second part, and terms with an adjective. */
import { describe, expect, it } from "vitest";
import { ABBREVIATIONS_SCANNER, CAPITALISATION_SCANNER } from "../../../../src/rules/variants";
import { classifyHeading } from "../../../../src/rules/variants/capitalisationHeadings";
import { inventedContext } from "../../../helpers/invented";

const found = (
  scanner: typeof ABBREVIATIONS_SCANNER,
  prefix: string,
  lines: readonly string[],
): string[] => {
  const all: string[] = [];
  scanner.scanDocument?.(inventedContext(lines), (_node, groupKey, formId) => {
    if (groupKey.startsWith(prefix)) all.push(`${groupKey.slice(prefix.length)}:${formId}`);
  });
  return all.sort();
};

describe("long form after a short form the author uses", () => {
  const given = "The surveyor asked for a certificate of completion (COC) in May.";
  const long = "A certificate of completion was then issued.";
  const forms = (...lines: string[]) =>
    found(ABBREVIATIONS_SCANNER, "abbreviation:long:", [given, ...lines]);

  it("is found when the short form is the author's", () => {
    expect(forms("The COC was late.", long)).toEqual(["COC:long", "COC:short"]);
  });

  it("stays quiet when the only later short form is quoted", () => {
    expect(forms("The email said “send the COC today”.", long)).toEqual([]);
  });
});

describe("heading case after a dash or colon", () => {
  it.each([
    "Appendix A — Costs",
    "Appendix B – Costs",
    "Annex C: Photographs",
    "Annex B: Photographs",
  ])("reads no case in %j", (text) => {
    expect(classifyHeading(text)).toBeNull();
  });

  it("reads the words that do show one", () => {
    expect(classifyHeading("Annex B: Site Photographs And Plans")).toBe("title");
    expect(classifyHeading("Annex B: Site photographs and plans")).toBe("sentence");
    expect(classifyHeading("The roof - its present state")).toBe("sentence");
  });
});

describe("a defined term with an adjective before it", () => {
  const forms = (...lines: string[]) =>
    found(CAPITALISATION_SCANNER, "capitalisation:phrase:", lines);

  it("is compared with the same term written small", () => {
    expect(
      forms("We noted the revised Handover Date.", "We noted the actual handover date."),
    ).toEqual(["handover date:lower", "handover date:title"]);
  });

  it("stays quiet on one form only", () => {
    expect(forms("We fitted a planned fire door.", "We checked the new fire door.")).toEqual([]);
  });

  it("does not let an unlisted word stand in for the determiner", () => {
    expect(forms("We noted the Handover Date.", "We noted the heavy handover date.")).toEqual([]);
  });
});
