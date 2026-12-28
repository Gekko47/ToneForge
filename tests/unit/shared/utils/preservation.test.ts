import { describe, expect, it } from "vitest";
import { droppedLiterals } from "../../../../src/shared/utils/preservation";

describe("what a change may not remove", () => {
  it.each([
    ["04 March 2026", "4 March 2026"],
    ["12500 units", "12,500 units"],
    ["12,500 units", "12500 units"],
    ["3 inspections", "three inspections"],
    ["2026-03-14", "14 March 2026"],
    ["2026-03-14", "March 14, 2026"],
    ["GBP 125,000", "£125,000"],
    ["The EMPLOYER left", "The Employer left"],
  ])("keeps the same thing written another way: %s as %s", (original, proposed) => {
    expect(droppedLiterals(original, proposed)).toEqual([]);
  });

  it.each([
    ["04 March 2026", "5 March 2026", "04"],
    ["12500 units", "12,501 units", "12500"],
    ["12500 units", "125,00 units", "12500"],
    ["3 inspections", "four inspections", "3"],
    ["23 inspections", "three inspections", "23"],
    ["1.3 m", "three m", "1.3"],
    ["2026-03-14", "15 March 2026", "2026-03-14"],
    ["2026-03-14", "14 May 2026", "2026-03-14"],
    ["USD 100", "$100", "USD"],
    ["CNY 100", "¥100", "CNY"],
    ["the NHS said", "the Nhs said", "NHS"],
    ["The EMPLOYER left", "The employer left", "EMPLOYER"],
    ["The EMPLOYER left", "The Employers left", "EMPLOYER"],
    ["see https://a.example/x", "see the site", "https://a.example/x"],
  ])("does not let %s become %s", (original, proposed, lost) => {
    expect(droppedLiterals(original, proposed)).toContain(lost);
  });
});
