import { describe, expect, it } from "vitest";
import { TypographyRulesSchema } from "../../../src/core/domain/StyleProfile";
import { findTypographyIssues } from "../../../src/rules/typography";

describe("space before a bracket", () => {
  it("asks for one space before nested brackets, not inside them", () => {
    const rules = TypographyRulesSchema.parse({ spaceBeforeParenthesis: true });
    const starts = (text: string) =>
      findTypographyIssues({ text, rules }).map((finding) => finding.range.start);
    expect(starts("centre(((x))) of")).toEqual([6]);
    expect(starts("as “(x)” says")).toEqual([]);
  });
});
