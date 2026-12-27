import { describe, expect, it } from "vitest";
import {
  buildResolution,
  collectVariantTally,
  NUMBER_DATE_ADAPTER,
  roundTripCheck,
  summariseGroups,
  VARIANT_ADAPTERS,
  VARIANT_KEY_ENTRIES,
  VARIANT_SCANNERS,
} from "../../../../src/rules/variants";
import { findNumberVariantIssues } from "../../../../src/rules/variants/numberDateVariants";
import { runDeterministicReview } from "../../../../src/analysis/deterministic/deterministicReviewEngine";
import { VARIANT_RULES } from "../../../../src/analysis/deterministic/rules/variantRules";
import { ruleByCategory } from "../../../../src/analysis/deterministic/ruleRegistry";
import { DOCUMENT_ONLY_RULE_IDS } from "../../../../src/analysis/deterministic/documentOnlyPolicy";
import { DETERMINISTIC_REPORTED_ONLY_CATEGORIES } from "../../../../src/changes/deterministicChanges";
import { planChanges } from "../../../../src/changes/planner";
import { FINDING_LABELS } from "../../../../src/taskpane/findingLabels";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import { expectWithinBudget, measureMedian, perfGuardsSkipped } from "../../../helpers/perfBudget";
import { buildSyntheticDocument } from "../../../helpers/syntheticDocument";
import { makeNode, makeRuleContext } from "./fixtures";

function profileWithNumbers(
  numbers: { internalConsistency?: boolean },
  numbersPolicy: { rangeStyle?: "enDash" | "hyphen" | "to" } = {},
) {
  const base = createEmptyProfile("Number variants");
  return StyleProfileSchema.parse({
    ...base,
    language: { ...base.language, numbers: { ...base.language.numbers, ...numbersPolicy } },
    variants: { numbers },
  });
}

function run(
  text: string,
  numbers: { internalConsistency?: boolean } = {},
  options: { profileFree?: boolean; rangeStyle?: "enDash" | "hyphen" | "to" } = {},
) {
  const profile = profileWithNumbers(numbers, {
    ...(options.rangeStyle === undefined ? {} : { rangeStyle: options.rangeStyle }),
  });
  const ruleContext = makeRuleContext({ nodes: [makeNode(text, 0)], profile });
  const context =
    options.profileFree === true
      ? {
          ...ruleContext,
          policy: { ...ruleContext.policy, profileFree: true as const },
        }
      : ruleContext;
  return findNumberVariantIssues(context, [NUMBER_DATE_ADAPTER.scanner]);
}

describe("number, date, time and range mixing", () => {
  it("reports a minority thousands separator and decimal separator", () => {
    const thousands = run("The figures are 1,000 and 2,000 and 3000.");
    expect(thousands).toHaveLength(1);
    expect(thousands[0]?.actual).toBe("3000");
    expect(thousands[0]?.expected).toBe("3,000");
    expect(thousands[0]?.deterministic?.groupKey).toBe("numbers:separator-thousands");

    const decimal = run("Values are 1,000.25 and 2,000.50 and 3,000,75.");
    expect(decimal).toHaveLength(1);
    expect(decimal[0]?.actual).toBe("3,000,75");
    expect(decimal[0]?.expected).toBe("3,000.75");
    expect(decimal[0]?.deterministic?.groupKey).toBe("numbers:separator-decimal");
  });

  it("stays silent when separators are uniform", () => {
    expect(run("The figures are 1,000 and 2,000 and 3,000.")).toEqual([]);
    expect(run("Values are 1,000.25 and 2,000.50.")).toEqual([]);
    expect(run("The total is 1234.")).toEqual([]);
  });

  it("reports minority date shapes across iso, day-first, month-first and textual forms", () => {
    const isoMinority = run("Dates are 25/12/2026, 26/12/2026 and 2026-12-27.");
    expect(isoMinority).toHaveLength(1);
    expect(isoMinority[0]?.actual).toBe("2026-12-27");
    expect(isoMinority[0]?.expected).toBe("27-12-2026");
    expect(isoMinority[0]?.deterministic).toMatchObject({
      groupKey: "numbers:date",
      classification: "internal_inconsistency",
    });

    const monthFirst = run("Dates are 12/25/2026, 01/15/2027 and 25/12/2026.");
    expect(monthFirst).toHaveLength(1);
    expect(monthFirst[0]?.actual).toBe("25/12/2026");
    expect(monthFirst[0]?.expected).toBe("12/25/2026");

    const textual = run("Dates are December 25, 2026, January 2, 2027 and 27/12/2026.");
    expect(textual).toHaveLength(1);
    expect(textual[0]?.actual).toBe("27/12/2026");
    expect(textual[0]?.expected).toBe("December 27, 2026");
  });

  it("stays silent when date shapes are uniform", () => {
    expect(run("Dates are 25/12/2026 and 26/12/2026.")).toEqual([]);
    expect(run("Dates are 2026-12-25 and 2026-12-26.")).toEqual([]);
  });

  it("reports an ambiguous date as possible_inconsistency only", () => {
    const findings = run("Dates are 2026-12-25, 2026-12-26 and 05/03/2026.");
    expect(findings).toHaveLength(1);
    expect(findings[0]?.actual).toBe("05/03/2026");
    expect(findings[0]?.expected).toBeUndefined();
    expect(findings[0]?.deterministic).toMatchObject({
      groupKey: "numbers:date",
      classification: "possible_inconsistency",
    });
    expect(findings[0]?.deterministic?.correctionReason).toMatch(/field order/i);
  });

  it("does not treat ambiguous dates as a dominant shape or flag them when uniform", () => {
    expect(run("Dates are 05/03/2026 and 06/04/2026.")).toEqual([]);
    expect(run("Dates are 05/03/2026, 06/04/2026 and 2026-12-25.")).toEqual([]);
  });

  it("reports minority 24-hour times against a 12-hour document and vice versa", () => {
    const twentyFourMinority = run("Times are 9:30 am, 10:45 am and 14:15.");
    expect(twentyFourMinority).toHaveLength(1);
    expect(twentyFourMinority[0]?.actual).toBe("14:15");
    expect(twentyFourMinority[0]?.expected).toBe("2:15 pm");
    expect(twentyFourMinority[0]?.deterministic?.groupKey).toBe("numbers:time");

    const twelveMinority = run("Times are 14:15, 16:30 and 9:45 pm.");
    expect(twelveMinority).toHaveLength(1);
    expect(twelveMinority[0]?.actual).toBe("9:45 pm");
    expect(twelveMinority[0]?.expected).toBe("21:45");

    expect(run("Times are 9:30 am and 10:45 am.")).toEqual([]);
    expect(run("Times are 14:15 and 16:30.")).toEqual([]);
  });

  it("reports minority am/pm marker forms", () => {
    const dotted = run("Times are 9 am, 10 am and 11 a.m.");
    expect(dotted).toHaveLength(1);
    expect(dotted[0]?.actual).toBe("11 a.m.");
    expect(dotted[0]?.expected).toBe("11 am");
    expect(dotted[0]?.deterministic?.groupKey).toBe("numbers:time-meridiem");

    const upper = run("Times are 9 am, 10 am and 11 AM.");
    expect(upper).toHaveLength(1);
    expect(upper[0]?.expected).toBe("11 am");

    expect(run("Times are 9 am and 10 am.")).toEqual([]);
  });

  it("reports minority range notation when the document is the only owner", () => {
    const hyphen = run("Ranges are 10–20, 30–40 and 50-60.", {}, { profileFree: true });
    expect(hyphen).toHaveLength(1);
    expect(hyphen[0]?.actual).toBe("50-60");
    expect(hyphen[0]?.expected).toBe("50–60");
    expect(hyphen[0]?.deterministic?.groupKey).toBe("numbers:range");

    // "to" is how a sentence says it, and a falling pair is not a range.
    expect(run("Ranges are 10–20, 30–40 and 50 to 60.", {}, { profileFree: true })).toEqual([]);
    expect(run("Ranges are 10–20, 30–40 and 90-60.", {}, { profileFree: true })).toEqual([]);

    expect(run("Ranges are 10–20 and 30–40.", {}, { profileFree: true })).toEqual([]);
  });

  it("exposes the profile's range form as a single expectation and stays silent for documents", () => {
    const contextFor = (rangeStyle: "enDash" | "hyphen" | "to") =>
      makeRuleContext({
        nodes: [makeNode("10-20", 0)],
        profile: profileWithNumbers({}, { rangeStyle }),
      });
    expect(
      NUMBER_DATE_ADAPTER.profileExpectation(contextFor("enDash").policy, "numbers:range"),
    ).toEqual({ mode: "single", formId: "en-dash" });
    expect(
      NUMBER_DATE_ADAPTER.profileExpectation(contextFor("hyphen").policy, "numbers:range"),
    ).toEqual({ mode: "single", formId: "hyphen" });
    expect(
      NUMBER_DATE_ADAPTER.profileExpectation(contextFor("to").policy, "numbers:range"),
    ).toEqual({ mode: "single", formId: "to" });
    expect(
      NUMBER_DATE_ADAPTER.profileExpectation(contextFor("enDash").policy, "numbers:percent"),
    ).toEqual({ mode: "silent" });
    expect(
      NUMBER_DATE_ADAPTER.profileExpectation(
        { ...contextFor("enDash").policy, profileFree: true },
        "numbers:range",
      ),
    ).toEqual({ mode: "silent" });
  });

  it("groups hyphen-dominant ranges as profile_conflict and leaves range findings to policy", async () => {
    const profile = createEmptyProfile("Range policy");
    const text = "Ranges: 10-12, 20-30 and 40–50.";
    const ruleContext = makeRuleContext({ nodes: [makeNode(text, 0)], profile });
    const tally = collectVariantTally(ruleContext, [NUMBER_DATE_ADAPTER.scanner]);
    const group = summariseGroups(tally, [NUMBER_DATE_ADAPTER], ruleContext.policy).find(
      (entry) => entry.groupKey === "numbers:range",
    );
    expect(group).toMatchObject({
      status: "profile_conflict",
      profileExpectation: { mode: "single", formId: "en-dash" },
    });

    const report = await runDeterministicReview({ context: ruleContext.context });
    expect(report.findings.some((finding) => finding.ruleId === "language/variantNumbers")).toBe(
      false,
    );
    const policyRanges = report.findings.filter(
      (finding) => finding.category === "language.number.range",
    );
    expect(policyRanges).toHaveLength(2);
    expect(
      report.findings.filter((finding) => finding.category === "typography.enDashSpacing"),
    ).toEqual([]);
    const plan = planChanges({
      findings: report.findings,
      docHash: "hash",
      baseDocId: "doc",
    });
    expect(plan.conflicts).toEqual([]);
    const policyIds = new Set(policyRanges.map((finding) => finding.id));
    expect(plan.changes).toHaveLength(2);
    expect(
      plan.changes.every(
        (change) => change.findingId !== undefined && policyIds.has(change.findingId),
      ),
    ).toBe(true);
  });

  it("skips standard part numbers, phone numbers and part identifiers as ranges", () => {
    expect(run("The ranges are 10–20, 30–40 and BS 8110-2.")).toEqual([]);
    expect(run("The refs are 10–20, 30–40 and 2024-117.")).toEqual([]);
    expect(run("Call 0161 496-0000 about ranges 10–20 and 30–40.")).toEqual([]);
  });

  it("reports minority percentage forms and spacing", () => {
    const word = run("Rates are 50%, 60% and 70 percent.");
    expect(word).toHaveLength(1);
    expect(word[0]?.actual).toBe("70 percent");
    expect(word[0]?.expected).toBe("70%");
    expect(word[0]?.deterministic?.groupKey).toBe("numbers:percent");

    const twoWords = run("Rates are 50%, 60% and 70 per cent.");
    expect(twoWords).toHaveLength(1);
    expect(twoWords[0]?.actual).toBe("70 per cent");
    expect(twoWords[0]?.expected).toBe("70%");

    const regression = run("5%, 6% and 10 per cent.");
    expect(regression).toHaveLength(1);
    expect(regression[0]?.actual).toBe("10 per cent");
    expect(regression[0]?.expected).toBe("10%");
    expect(regression[0]?.deterministic?.groupKey).toBe("numbers:percent");

    const spacedDominant = run("Rates are 5 %, 6 % and 10 percent.");
    expect(spacedDominant).toHaveLength(1);
    expect(spacedDominant[0]?.actual).toBe("10 percent");
    expect(spacedDominant[0]?.expected).toBe("10 %");

    const spacing = run("Rates are 50%, 60% and 70 %.");
    expect(spacing).toHaveLength(1);
    expect(spacing[0]?.actual).toBe("70 %");
    expect(spacing[0]?.expected).toBe("70%");
    expect(spacing[0]?.deterministic?.groupKey).toBe("numbers:percent-spacing");

    expect(run("Rates are 50% and 60%.")).toEqual([]);
  });

  it("renders a chosen percent symbol with the document's dominant spacing", () => {
    const text = "Rates are 5 %, 6 % and 10 percent.";
    const ruleContext = makeRuleContext({
      nodes: [makeNode(text, 0)],
      profile: profileWithNumbers({}),
    });
    const tally = collectVariantTally(ruleContext, [NUMBER_DATE_ADAPTER.scanner]);
    const summary = summariseGroups(tally, [NUMBER_DATE_ADAPTER], ruleContext.policy).find(
      (entry) => entry.groupKey === "numbers:percent",
    );
    if (summary === undefined) throw new Error("missing numbers:percent summary");
    const resolution = buildResolution(summary, "follow_document", tally.occurrences);
    expect(resolution.findings).toHaveLength(1);
    expect(resolution.findings[0]?.expected).toBe("10 %");
  });

  it("recognises every shared variantKey percentage surface", () => {
    const entry = VARIANT_KEY_ENTRIES.find((candidate) => candidate.key === "numbers:percent");
    expect(entry).toBeDefined();
    entry?.surfaces.forEach((surface) => {
      const text = surface === "%" ? "50%" : `50 ${surface}`;
      const emits: string[] = [];
      NUMBER_DATE_ADAPTER.scanner.scan(text, (groupKey) => emits.push(groupKey));
      expect(emits, text).toContain("numbers:percent");
    });
  });

  it("reports minority currency presentations", () => {
    const iso = run("Costs are $100, $200 and USD 300.");
    expect(iso).toHaveLength(1);
    expect(iso[0]?.actual).toBe("USD 300");
    expect(iso[0]?.expected).toBeUndefined();
    expect(iso[0]?.deterministic?.groupKey).toBe("numbers:currency");

    const spelled = run("Costs are $100, $200 and 300 dollars.");
    expect(spelled).toHaveLength(1);
    expect(spelled[0]?.actual).toBe("300 dollars");
    expect(spelled[0]?.expected).toBeUndefined();

    expect(run("Costs are $100 and $200.")).toEqual([]);
  });

  it("reports minority ordinal forms", () => {
    const findings = run("Take the 1st, the 2nd and the third.");
    expect(findings).toHaveLength(1);
    expect(findings[0]?.actual).toBe("third");
    expect(findings[0]?.expected).toBe("3rd");
    expect(findings[0]?.deterministic?.groupKey).toBe("numbers:ordinal");
    expect(run("Take the 1st and the 2nd.")).toEqual([]);
  });

  it.each([
    "See 3.3.94 and 1.1.10. It opened on 25/12/2026.",
    "It opened on 29/10/2023 and closed on 04/11/2023.",
    "The sum of 10,800 rose from 1000 by 12,400.",
    "The catch was 8.475 tonnes of 10,800 and 12,400 sold.",
    "Rows 600 900 and 65 43 126 follow 10,800 and 12,400.",
    "Order 25000 and drawing 30200 cost 10,800 and 12,400.",
    "We first tested the 25th sample on the 1st of May.",
    "In real 2011 dollars the cost is $40 and $50.",
    "Call +1.212.789.3681 about the 10,800 and 12,400.",
  ])("reads no mixed convention in: %s", (text) => {
    expect(run(text, {}, { profileFree: true })).toEqual([]);
  });

  it("excludes years, identifiers, dates and times from separator and range scans", () => {
    expect(run("Years 2024 and 1999 carry no figures.")).toEqual([]);
    expect(run("The year 2024 and the year 2025 both appear.")).toEqual([]);
    expect(run("IDs are AB-1234, CD-5678 and SKU 1234A.")).toEqual([]);
    expect(run("The date is 2026-12-25 and the range is 10–20.")).toEqual([]);
    expect(run("The time is 21:30 and the date is 2026-12-25.")).toEqual([]);
  });

  it("emits no finding when the numbers setting is off", () => {
    expect(
      run("The figures are 1,000 and 2,000 and 3000.", { internalConsistency: false }),
    ).toEqual([]);
  });
});

describe("number variant adapter round trip", () => {
  function occurrenceIn(text: string, groupKey: string, formId: string) {
    const ruleContext = makeRuleContext({ nodes: [makeNode(text, 0)] });
    const tally = collectVariantTally(ruleContext, [NUMBER_DATE_ADAPTER.scanner]);
    const group = tally.groups.find((candidate) => candidate.groupKey === groupKey);
    const occurrence = group?.occurrences.find((candidate) => candidate.formId === formId);
    if (occurrence === undefined) throw new Error(`missing ${groupKey}/${formId} in "${text}"`);
    return occurrence;
  }

  it("renders exact targets and reports manual targets", () => {
    const problems = roundTripCheck(NUMBER_DATE_ADAPTER, [
      {
        text: "30000.00 was paid",
        occurrence: occurrenceIn("30000.00 was paid", "numbers:separator-thousands", "none"),
        targetFormId: "comma",
      },
      {
        text: "3,000,75",
        occurrence: occurrenceIn("3,000,75", "numbers:separator-decimal", "comma"),
        targetFormId: "dot",
      },
      {
        text: "2026-12-25",
        occurrence: occurrenceIn("2026-12-25", "numbers:date", "iso"),
        targetFormId: "day-first",
      },
      {
        text: "December 25, 2026",
        occurrence: occurrenceIn("December 25, 2026", "numbers:date", "text-month-first"),
        targetFormId: "text-day-first",
      },
      {
        text: "14:15",
        occurrence: occurrenceIn("14:15", "numbers:time", "24h"),
        targetFormId: "12h",
      },
      {
        text: "9:30 am",
        occurrence: occurrenceIn("9:30 am", "numbers:time", "12h"),
        targetFormId: "24h",
      },
      {
        text: "9 am",
        occurrence: occurrenceIn("9 am", "numbers:time-meridiem", "plain"),
        targetFormId: "dotted",
      },
      {
        text: "10–20",
        occurrence: occurrenceIn("10–20", "numbers:range", "en-dash"),
        targetFormId: "hyphen",
      },
      {
        text: "50%",
        occurrence: occurrenceIn("50%", "numbers:percent", "percent-symbol"),
        targetFormId: "percent-word",
      },
      {
        text: "50 %",
        occurrence: occurrenceIn("50 %", "numbers:percent-spacing", "spaced"),
        targetFormId: "unspaced",
      },
      {
        text: "the 1st",
        occurrence: occurrenceIn("the 1st", "numbers:ordinal", "numeric-ordinal"),
        targetFormId: "word-ordinal",
      },
      {
        text: "the third",
        occurrence: occurrenceIn("the third", "numbers:ordinal", "word-ordinal"),
        targetFormId: "numeric-ordinal",
      },
      {
        text: "$100",
        occurrence: occurrenceIn("$100", "numbers:currency", "currency-symbol"),
        targetFormId: "iso-code",
        expectManual: true,
      },
      {
        text: "05/03/2026",
        occurrence: occurrenceIn("05/03/2026", "numbers:date", "numeric-ambiguous"),
        targetFormId: "iso",
        expectManual: true,
      },
      {
        text: "1,234.56",
        occurrence: occurrenceIn("1,234.56", "numbers:separator-thousands", "comma"),
        targetFormId: "dot",
        expectManual: true,
      },
    ]);
    expect(problems).toEqual([]);
  });
});

describe("number variant rule registration", () => {
  it("registers the rule, adapter, profile paths and labels", () => {
    const rule = VARIANT_RULES.find((candidate) => candidate.id === "language/variantNumbers");
    expect(rule).toBeDefined();
    expect(rule).toMatchObject({
      group: "language",
      scope: "text",
      category: "language.variant.numbers",
      requiresProfile: false,
      classification: "internal_inconsistency",
      correctable: false,
      profilePaths: ["variants.numbers.internalConsistency"],
    });
    expect(ruleByCategory("language.variant.numbers")?.id).toBe("language/variantNumbers");
    expect(VARIANT_ADAPTERS.some((adapter) => adapter.family === "numbers")).toBe(true);
    expect(VARIANT_SCANNERS).toContain(NUMBER_DATE_ADAPTER.scanner);
    expect(DOCUMENT_ONLY_RULE_IDS).toContain("language/variantNumbers");
    expect(DETERMINISTIC_REPORTED_ONLY_CATEGORIES.has("language.variant.numbers")).toBe(true);
    expect(
      FINDING_LABELS["language/variantNumbers"]?.categories?.["language.variant.numbers"],
    ).toBeDefined();
  });
});

describe("number variant rule performance", () => {
  it("stays within the per-rule budget on the 50,000-word fixture", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[number-variant-perf] skipped (TF_PERF=skip): no measurement was recorded");
      return;
    }
    const synthetic = buildSyntheticDocument({ words: 50_000, seed: 1 });
    const ruleContext = makeRuleContext({
      nodes: synthetic.nodes,
      fullText: synthetic.analysisText,
      profile: profileWithNumbers({}),
    });
    const first = findNumberVariantIssues(ruleContext, VARIANT_SCANNERS);
    expect(Array.isArray(first)).toBe(true);
    const medianMs = await measureMedian(() => {
      findNumberVariantIssues(
        makeRuleContext({
          nodes: synthetic.nodes,
          fullText: synthetic.analysisText,
          profile: profileWithNumbers({}),
        }),
        [NUMBER_DATE_ADAPTER.scanner],
      );
    });
    console.warn(
      `[number-variant-perf] numbers rule median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`,
    );
    expectWithinBudget(medianMs, 150, 2, "number variant rule");
  }, 60_000);
});
