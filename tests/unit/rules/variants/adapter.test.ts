import { describe, expect, it } from "vitest";
import { roundTripCheck, type VariantFamilyAdapter } from "../../../../src/rules/variants/adapter";
import type { VariantOccurrence } from "../../../../src/rules/variants/types";
import { literalScanner } from "./fixtures";

const scanner = literalScanner("spelling", "spelling:pair", [
  ["a", "alpha"],
  ["b", "beta"],
]);

function adapter(overrides: Partial<VariantFamilyAdapter> = {}): VariantFamilyAdapter {
  return {
    family: "spelling",
    scanner,
    exactRender: true,
    profileExpectation: () => ({ mode: "silent" }),
    render: (occurrence, targetFormId) => {
      if (targetFormId === "b" && occurrence.text === "alpha") {
        return { text: "beta", exact: true };
      }
      if (targetFormId === "a" && occurrence.text === "beta") {
        return { text: "alpha", exact: true };
      }
      return { manual: "cannot render this pair" };
    },
    ...overrides,
  };
}

function occurrence(text: string): VariantOccurrence {
  return {
    nodeId: "node-0",
    nodeStart: 0,
    nodeEnd: text.length,
    documentStart: 0,
    documentEnd: text.length,
    text,
    formId: "a",
    groupKey: "spelling:pair",
    family: "spelling",
  };
}

describe("roundTripCheck", () => {
  it("passes when an exact render scans back once at the same offset", () => {
    const problems = roundTripCheck(adapter(), [
      { text: "alpha", occurrence: occurrence("alpha"), targetFormId: "b" },
    ]);
    expect(problems).toEqual([]);
  });

  it("reports a render that scans back as a different form or location", () => {
    const wrong = adapter({
      render: () => ({ text: "gamma", exact: true }),
    });
    const problems = roundTripCheck(wrong, [
      { text: "alpha", occurrence: occurrence("alpha"), targetFormId: "b" },
    ]);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/expected one b occurrence/);
  });

  it("reports an exact render when manual was expected and vice versa", () => {
    const manualAdapter = adapter({
      render: () => ({ manual: "needs a human" }),
    });
    expect(
      roundTripCheck(manualAdapter, [
        { text: "alpha", occurrence: occurrence("alpha"), targetFormId: "b" },
      ]),
    ).toEqual([expect.stringMatching(/rendered manually/)]);
    expect(
      roundTripCheck(manualAdapter, [
        {
          text: "alpha",
          occurrence: occurrence("alpha"),
          targetFormId: "b",
          expectManual: true,
        },
      ]),
    ).toEqual([]);
    expect(
      roundTripCheck(adapter(), [
        {
          text: "alpha",
          occurrence: occurrence("alpha"),
          targetFormId: "b",
          expectManual: true,
        },
      ]),
    ).toEqual([expect.stringMatching(/expected a manual render/)]);
  });
});
