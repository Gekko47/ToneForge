import { describe, expect, it } from "vitest";
import { groupHeadline } from "../../../src/taskpane/workspace/presenters/styleGroupSummary";
import { summary } from "../../fixtures/styleGroupFixtures";

const form = (formId: string, label: string, count: number, example: string) => ({
  formId,
  label,
  count,
  share: 0.5,
  example,
});

describe("a Style finding's title", () => {
  it("shows the document's own words with their counts", () => {
    const group = summary({
      label: "Spelling (-ise / -ize): organ",
      forms: [
        form("a", "British -ise spelling", 14, "organise"),
        form("b", "American -ize spelling", 1, "organize"),
      ],
    });
    expect(groupHeadline(group)).toBe("Spelling: organise (14), organize (1)");
  });

  it("names the forms when the text is only marks or brackets", () => {
    const group = summary({
      label: "Citation system",
      forms: [
        form("a", "Numbered", 2, "[1]"),
        form("b", "Author and date", 1, "(Harlow, 2024)"),
        form("c", "Footnote", 1, "¹"),
      ],
    });
    expect(groupHeadline(group)).toBe("Citation system: Numbered (2), Author and date (1), 1 more");
  });

  it("says what the profile uses when the document has one other form", () => {
    const group = summary({
      label: "Spelling (-our / -or): color",
      groupKey: "spelling:our:color",
      family: "spelling",
      forms: [form("b", "-or", 4, "color")],
      profileExpectation: { mode: "single", formId: "a" },
      status: "profile_conflict",
    });
    expect(groupHeadline(group)).toMatch(/^Spelling: color \(4\), your profile uses /);
  });
});
