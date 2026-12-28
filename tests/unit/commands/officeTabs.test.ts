import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validateOfficeTabs } from "../../../scripts/manifest-office-tabs.mjs";

function errorsIn(xml: string): string[] {
  const errors: string[] = [];
  validateOfficeTabs(xml, errors);
  return errors;
}

describe("the ribbon tab", () => {
  const xml = readFileSync("manifest.xml", "utf8");

  it("is a custom tab with a label, which Word shows", () => {
    expect(errorsIn(xml)).toEqual([]);
    expect(xml).toMatch(
      /<CustomTab id="ToneForge">[\s\S]*<\/Group>\s*<Label resid="ToneForge.TabLabel" \/>\s*<\/CustomTab>/,
    );
  });

  it("is refused when declared as one of Word's own tabs, which Word drops", () => {
    expect(
      errorsIn(xml.replace('<CustomTab id="ToneForge">', '<OfficeTab id="ToneForge">')),
    ).toEqual([expect.stringContaining('OfficeTab "ToneForge" is not a built-in Word tab')]);
  });
});
