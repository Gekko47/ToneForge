import { describe, expect, it } from "vitest";
import {
  locateValueSpan,
  QUOTE_NOT_UNIQUE,
  VALUE_NOT_UNIQUE,
} from "../../../../../src/analysis/consistency/alignment/locateValueSpan";
import {
  DIFFERENT_CONTEXT,
  NO_SINGLE_VALUE,
  NOT_VERIFIED,
  valueAlignment,
  ValueAlignmentProposalSchema,
} from "../../../../../src/analysis/consistency/alignment/valueAlignment";
import type { ConsistencyIssue } from "../../../../../src/analysis/consistency/contracts/report";
import { renderValue } from "../../../../../src/analysis/consistency/alignment/renderValue";
import { quotedValues } from "../../../../../src/analysis/consistency/verification/valueReparse";

function issueFor(
  left: string,
  right: string,
  overrides: Partial<ConsistencyIssue> = {},
): ConsistencyIssue {
  return {
    checkId: "C2",
    fingerprint: "f",
    title: "t",
    detail: "d",
    severity: "warning",
    confidence: 0.9,
    actionable: true,
    nodeIds: ["a", "b"],
    evidence: { left, right, sectionLeft: "1", sectionRight: "5.2" },
    verification: { tier: "direct", confidence: "high", label: "found by direct comparison" },
    ...overrides,
  };
}

/** Keep statement A and propose the change to statement B. */
function align(left: string, right: string, overrides: Partial<ConsistencyIssue> = {}) {
  const proposal = valueAlignment({
    issue: issueFor(left, right, overrides),
    keep: "left",
    fullText: `${left} ${right}`,
  });
  return ValueAlignmentProposalSchema.parse(proposal);
}

const CASES = [
  ["quantity", "The works took 14 weeks.", "Delay ran 12 weeks.", "12 weeks", "14 weeks"],
  ["percentage", "Progress was 40%.", "It reached 35%.", "35%", "40%"],
  [
    "currency",
    "The claim is £1,200,000.",
    "A sum of £950,000 is sought.",
    "£950,000",
    "£1,200,000",
  ],
  [
    "long date",
    "Completion was 3 March 2025.",
    "It finished 9 April 2025.",
    "9 April 2025",
    "3 March 2025",
  ],
  ["count", "There were 7.", "The register lists 9.", "9", "7"],
] as const;

describe("valueAlignment", () => {
  it.each(CASES)("aligns a %s by replacing only the value", (_kind, left, right, from, to) => {
    const proposal = align(left, right);
    if (!proposal.ok) throw new Error(proposal.reason);
    const fullText = `${left} ${right}`;

    expect(proposal.originalText).toBe(from);
    expect(proposal.replacementText).toBe(to);
    expect(fullText.slice(proposal.range.start, proposal.range.end)).toBe(from);
    const after =
      fullText.slice(0, proposal.range.start) +
      proposal.replacementText +
      fullText.slice(proposal.range.end);
    expect(quotedValues(after.slice(left.length + 1))[0]?.value).toBe(quotedValues(left)[0]?.value);
    expect(proposal.preview).toBe(`${from} → ${to} (5.2)`);
    expect(proposal.dependantsNote).toContain("not recalculated");
  });

  it("writes the chosen date in the other statement's style", () => {
    const proposal = align("Completion was 3 March 2025.", "It finished 2025-04-09.");
    expect(proposal.ok && proposal.replacementText).toBe("2025-03-03");
  });

  it("keeps the other statement's thousands separator", () => {
    const proposal = align("It cost 12,500 pounds.", "It cost 9000 pounds.");
    expect(proposal.ok && proposal.replacementText).toBe("12500 pounds");
  });

  it.each<[string, Partial<ConsistencyIssue>, string]>([
    ["is only possible", { verification: undefined }, NOT_VERIFIED],
    [
      "is about a different period",
      {
        comparison: {
          checks: [{ label: "Same period", result: "failed" }],
        } as unknown as ConsistencyIssue["comparison"],
      },
      DIFFERENT_CONTEXT,
    ],
  ])("refuses a difference that %s", (_label, overrides, reason) => {
    expect(align("It took 14 weeks.", "Delay ran 12 weeks.", overrides)).toEqual({
      ok: false,
      reason,
    });
  });

  it.each([
    ["two values", "It took 14 weeks over 3 phases.", "Delay ran 12 weeks."],
    ["different kinds", "It took 14 weeks.", "It was 3 March 2025."],
    ["no value", "It was late.", "Delay ran 12 weeks."],
  ])("refuses when there are %s", (_label, left, right) => {
    expect(align(left, right)).toEqual({ ok: false, reason: NO_SINGLE_VALUE });
  });

  it("answers for a hundred differences well inside 100 ms", () => {
    const filler = Array.from({ length: 500 }, (_, i) => `Paragraph ${i} says nothing.`).join(" ");
    const issue = issueFor("It took 14 weeks.", "Delay ran 12 weeks.");
    const fullText = `${filler} It took 14 weeks. Delay ran 12 weeks.`;
    const started = performance.now();
    Array.from({ length: 100 }, () => valueAlignment({ issue, keep: "left", fullText }));
    expect(performance.now() - started).toBeLessThan(100);
  });
});

describe("locateValueSpan", () => {
  it("needs the sentence exactly once and the value exactly once in it", () => {
    expect(locateValueSpan("A 12. A 12.", "A 12.", "12")).toEqual({
      ok: false,
      reason: QUOTE_NOT_UNIQUE,
    });
    expect(locateValueSpan("nothing", "A 12.", "12")).toEqual({
      ok: false,
      reason: QUOTE_NOT_UNIQUE,
    });
    expect(locateValueSpan("12 and 12.", "12 and 12.", "12")).toEqual({
      ok: false,
      reason: VALUE_NOT_UNIQUE,
    });
  });
});

describe("renderValue keeps scale and sign", () => {
  const render = (chosen: string, other: string) =>
    renderValue(quotedValues(chosen)[0]!, quotedValues(other)[0]!);

  it.each([
    ["£5m", "£7,000,000", "£5m"],
    ["£5,000", "£7k", "£5,000"],
    ["-5%", "7%", "-5%"],
    ["5%", "-7%", "5%"],
    ["-5%", "-7%", "-5%"],
  ])("writes %s over %s", (chosen, other, expected) => {
    expect(render(chosen, other)).toBe(expected);
  });
});
