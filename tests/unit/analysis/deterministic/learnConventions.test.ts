import { describe, expect, it } from "vitest";
import {
  applyLearned,
  createLearnedBase,
  learnConventions,
} from "../../../../src/analysis/deterministic/learnConventions";
import { createExpertReportProfile } from "../../../../src/core/domain/expertReportProfile";

const BRITISH = [
  "The programme was organised on 3 May 2021 and weighed 10 kg, or 5%.",
  "The labour was recognised on 4 May 2021 and weighed 12 kg, or 6%.",
  "The colour of the centre was realised on 5 May 2021 at 14 kg, or 7%.",
  "Its behaviour was analysed, and “one” or “two” were found.",
];

const forms = (text: string): Record<string, string> =>
  Object.fromEntries(learnConventions(text).conventions.map(({ label, form }) => [label, form]));

describe("learning a style on the computer (UX-P2)", () => {
  it.each(["\n", "\n\n", "\r\n"])("adds up one setting across different words (%j)", (gap) => {
    const learned = forms(BRITISH.join(gap));
    expect(learned).toMatchObject({
      English: "British",
      "Unit spacing": "Spaced",
      "Percentage spacing": "Unspaced",
    });
    expect(Object.keys(learned).filter((label) => label.startsWith("Spelling"))).toHaveLength(1);
    expect(learned["Date shape"]).toContain("Day first");
  });

  it("learns American spelling", () => {
    const text = "The color was gray. The labor was good. The behavior was analyzed at the center.";
    expect(forms(text)["English"]).toBe("American");
  });

  it("sets nothing used fewer than three times", () => {
    expect(learnConventions("It weighed 10 kg, or 5%.").conventions).toEqual([]);
    expect(learnConventions("")).toEqual({ conventions: [], mixed: [] });
  });

  it("names a mixed convention instead of guessing", () => {
    const { conventions, mixed } = learnConventions(
      "The rates were 5%, 6 %, 7%, 8 %, 9% and 10 % in the six periods.",
    );
    expect(conventions).toEqual([]);
    expect(mixed).toEqual(["Percentage spacing"]);
  });

  it("does not settle on a dash for a writer who also writes 10 to 20", () => {
    const dashes = "See pages 1-2, 3-4, 5-6, 7-8 and 10-12.";
    expect(learnConventions(dashes).conventions.map(({ label }) => label)).toEqual([
      "Range notation",
    ]);
    const { conventions, mixed } = learnConventions(
      `${dashes} It takes 10 to 20 or 30 to 40 days.`,
    );
    expect(conventions).toEqual([]);
    expect(mixed).toEqual(["Range notation"]);
  });

  it("changes only what is kept", () => {
    const { conventions } = learnConventions(BRITISH.join("\n"));
    const base = createLearnedBase("House");
    const all = applyLearned(base, conventions);
    expect(all.language.locale).toBe("en-GB");
    expect(all.variants?.spelling?.enforceLocale).toBe(true);
    expect(all.language.dates.formats).toEqual([
      { id: "day-month-year", format: "D MMMM YYYY", preferred: true },
    ]);
    expect(applyLearned(base, [])).toEqual(base);

    const report = createExpertReportProfile();
    const dates = conventions.filter(({ label }) => label === "Date shape");
    expect(applyLearned(report, dates).variants).toEqual(report.variants);
  });
});
