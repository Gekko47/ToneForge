import { describe, expect, it } from "vitest";
import type { Change } from "../../../src/core/domain/Change";
import { mayReplaceNumber } from "../../../src/word/authorisedValueChange";

function change(overrides: Partial<Change> = {}): Change {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    type: "replaceText",
    range: { start: 0, end: 8, unit: "character" },
    payload: { text: "14 weeks" },
    source: "user",
    approvalState: "approved",
    precondition: { kind: "text", expectedText: "12 weeks" },
    replacesValue: true,
    ...overrides,
  };
}

describe("replacing a figure the author decided on", () => {
  it("lets the decided figure change", () => {
    expect(mayReplaceNumber(change(), "12")).toBe(true);
  });

  it.each<[string, Partial<Change>]>([
    ["is not marked as a value replacement", { replacesValue: false }],
    ["did not come from the author", { source: "ai" }],
    ["is not approved", { approvalState: "pending" }],
    ["rewrites a whole paragraph", { range: { start: 0, end: 1, unit: "paragraph" } }],
    ["covers a passage", { precondition: { kind: "text", expectedText: "12 ".repeat(30) } }],
    ["spans lines", { precondition: { kind: "text", expectedText: "12\nweeks" } }],
  ])("refuses a change that %s", (_label, overrides) => {
    expect(mayReplaceNumber(change(overrides), "12")).toBe(false);
  });

  it("never excuses a dropped link or acronym", () => {
    expect(mayReplaceNumber(change(), "NEC")).toBe(false);
    expect(mayReplaceNumber(change(), "https://example.com")).toBe(false);
  });
});
