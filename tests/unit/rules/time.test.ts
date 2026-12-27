/**
 * `language.time` — how a time of day is written (A4).
 *
 * The analogue of dates and currency: the same instant written two ways. Spacing
 * and the case of the am/pm marker are pure renderings and so correctable; the
 * clock convention is not, because `9 pm` and `21:00` differ by which half of the
 * day the time is in, and that is the author's fact rather than a rendering.
 *
 * **The anchor is the point.** Without the leading digit the marker would match
 * the verb in "I am", so the check is anchored on a time and never on the two
 * letters, which is what these tests pin.
 */

import { describe, expect, it } from "vitest";

import { findTimeIssues } from "../../../src/rules/language";
import { LanguageConventionProfileSchema } from "../../../src/core/domain/StyleProfile";
import type { LanguageConventionProfile, TimeProfile } from "../../../src/core/domain/StyleProfile";
import type { Finding } from "../../../src/core/domain/Finding";

const SPACING = "language.time.spacing";
const CASE = "language.time.meridiemCase";
const FORMAT = "language.time.format";

function profile(time: Partial<TimeProfile> = {}): LanguageConventionProfile {
  return LanguageConventionProfileSchema.parse({ time });
}

function timeFindings(text: string, time: Partial<TimeProfile> = {}): Finding[] {
  return findTimeIssues({ text, rules: profile(time) }).filter((finding) =>
    finding.category.startsWith("language.time."),
  );
}

describe("spacing between a time and its am/pm marker", () => {
  it("asks for a space when the house writes `9 pm`", () => {
    const findings = timeFindings("Meet at 9pm.", { spacing: "space" });

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      category: SPACING,
      actual: "",
      expected: " ",
      deterministic: { profilePath: "language.time.spacing", correctionAvailable: true },
    });
    // An insertion at the seam between the digits and the marker.
    expect(findings[0]?.range).toEqual({ start: 9, end: 9, unit: "character" });
  });

  it("asks for no space when the house writes `9pm`", () => {
    const findings = timeFindings("Meet at 9 pm.", { spacing: "tight" });

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ category: SPACING, actual: " ", expected: "" });
    expect(findings[0]?.range).toEqual({ start: 9, end: 10, unit: "character" });
  });

  it("says nothing about a time already spaced as the house wants", () => {
    expect(timeFindings("Meet at 9 pm.", { spacing: "space" })).toEqual([]);
  });

  it("reads a time with minutes, not just a bare hour", () => {
    expect(timeFindings("Meet at 9:30pm.", { spacing: "space" })).toHaveLength(1);
  });
});

describe("the case of the am/pm marker", () => {
  it("lower-cases an upper-case marker when the house writes `9 pm`", () => {
    const findings = timeFindings("Meet at 9 PM.", { meridiemCase: "lower" });

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ category: CASE, actual: "PM", expected: "pm" });
  });

  it("upper-cases a lower-case marker when the house writes `9 PM`", () => {
    const findings = timeFindings("Meet at 9 pm.", { meridiemCase: "upper" });

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ category: CASE, actual: "pm", expected: "PM" });
  });

  it("says nothing about a marker already in the wanted case", () => {
    expect(timeFindings("Meet at 9 pm.", { meridiemCase: "lower" })).toEqual([]);
  });
});

describe("the clock convention is reported, never rewritten", () => {
  it("reports a 12-hour time when the house prefers the 24-hour clock", () => {
    const findings = timeFindings("Meet at 9 pm.", { format: "24" });

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      category: FORMAT,
      deterministic: { profilePath: "language.time.format", correctionAvailable: false },
    });
    expect(findings[0]?.deterministic?.correctionReason).toMatch(/which half of the day/);
  });

  it("reports a 24-hour time when the house prefers the 12-hour clock", () => {
    const findings = timeFindings("Meet at 21:00.", { format: "12" });

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ category: FORMAT, actual: "21:00" });
    expect(findings[0]?.deterministic?.correctionReason).toMatch(/am or pm/);
  });

  it("says nothing when the time already matches the wanted clock", () => {
    expect(timeFindings("Meet at 9 pm.", { format: "12" })).toEqual([]);
    expect(timeFindings("Meet at 21:00.", { format: "24" })).toEqual([]);
  });

  it("anchors the format finding on the digits, so it overlaps no correction", () => {
    const findings = timeFindings("Meet at 9 pm.", {
      format: "24",
      spacing: "tight",
      meridiemCase: "upper",
    });

    const ranges = findings.map((finding) => finding.range);
    ranges.forEach((left, index) => {
      ranges.slice(index + 1).forEach((right) => {
        expect(left.start < right.end && right.start < left.end).toBe(false);
      });
    });
  });
});

describe("the anchor keeps the verb out of it", () => {
  it("does not read `I am` as a time, whatever the house has set", () => {
    expect(
      timeFindings("I am ready at the desk.", {
        spacing: "space",
        meridiemCase: "upper",
        format: "24",
      }),
    ).toEqual([]);
  });

  it("says nothing at all when the house has expressed no preference", () => {
    expect(timeFindings("Meet at 9pm and again at 9 PM.")).toEqual([]);
  });
});

describe("the setting is wired end to end", () => {
  it("is a category the registered rule emits", async () => {
    const { DETERMINISTIC_RULES } =
      await import("../../../src/analysis/deterministic/ruleRegistry");
    const rule = DETERMINISTIC_RULES.find((entry) => entry.id === "language/time");

    expect(rule?.emits).toEqual([SPACING, CASE, FORMAT]);
  });

  it("is correctable for spacing and case, and reported-only for the clock", async () => {
    const { DETERMINISTIC_CORRECTABLE_CATEGORIES, DETERMINISTIC_REPORTED_ONLY_CATEGORIES } =
      await import("../../../src/changes/deterministicChanges");

    expect(DETERMINISTIC_CORRECTABLE_CATEGORIES.has(SPACING)).toBe(true);
    expect(DETERMINISTIC_CORRECTABLE_CATEGORIES.has(CASE)).toBe(true);
    expect(DETERMINISTIC_REPORTED_ONLY_CATEGORIES.has(FORMAT)).toBe(true);
    expect(DETERMINISTIC_CORRECTABLE_CATEGORIES.has(FORMAT)).toBe(false);
  });
});

describe("a 12-hour house", () => {
  it("does not read a time with its am or pm as a 24-hour one", () => {
    const text = "It opened at 9:45am, 10:00 am, 11:30AM and 2:30 p.m. that day.";
    expect(timeFindings(text, { format: "12" })).toEqual([]);
    expect(timeFindings("It closed at 17:30.", { format: "12" })).toHaveLength(1);
  });
});
