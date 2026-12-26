/**
 * A house style to start from: an expert report for legal proceedings in the UK (ST-22).
 *
 * Every choice here is an ordinary profile setting, shown and changed on the profile page.
 * Whatever differs between good reports is left unset, and the checks that compare the
 * document with itself still apply to it.
 */
import { createEmptyProfile, StyleProfileSchema, type StyleProfile } from "./StyleProfile";

export const EXPERT_REPORT_NAME = "UK expert report";

export function createExpertReportProfile(): StyleProfile {
  const blank = createEmptyProfile(EXPERT_REPORT_NAME);
  return StyleProfileSchema.parse({
    ...blank,
    typography: {
      ...blank.typography,
      thousandsSeparator: "comma",
      // Signature blocks and exhibit lists are set out with tabs, and "10 kg" is kept together.
      flagTabs: false,
      nonBreakingSpace: "preserve",
      ellipsis: "three-dots",
    },
    language: {
      ...blank.language,
      locale: "en-GB",
      // "£8.2 million", "£8,200,000" and "(5,135)" all belong in one report.
      numbers: { ...blank.language.numbers, negativeNumber: "asWritten", rangeStyle: "asWritten" },
      currency: { ...blank.language.currency, magnitude: "asWritten" },
      dates: {
        formats: [{ id: "day-month-year", format: "D MMMM YYYY", preferred: true }],
        requireUnambiguous: true,
      },
    },
    variants: {
      spelling: { enforceLocale: true, preferred: { ise: "a" } },
      usage: { contractions: "avoid" },
    },
  });
}
