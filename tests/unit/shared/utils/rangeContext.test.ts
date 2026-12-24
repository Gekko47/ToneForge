import { describe, expect, it } from "vitest";
import {
  isIdentifierRangeContext,
  isNumericRangeDash,
} from "../../../../src/shared/utils/rangeContext";

function guardIn(text: string, span: string) {
  const start = text.indexOf(span);
  expect(start).toBeGreaterThanOrEqual(0);
  return isIdentifierRangeContext(text, start, start + span.length);
}

describe("isIdentifierRangeContext", () => {
  it("guards standards prefixes and part-number suffixes", () => {
    expect(guardIn("BS 8110-2", "8110-2")).toBe(true);
    expect(guardIn("BS EN 1991-1-1", "1991-1")).toBe(true);
    expect(guardIn("BS 5628 Part 2-1", "2-1")).toBe(true);
    expect(guardIn("Pages 10-20", "10-20")).toBe(false);
  });

  it("guards phone numbers including country codes and chained dashes", () => {
    expect(guardIn("0161 496-0000", "496-0000")).toBe(true);
    expect(guardIn("Call +44 161 496-0000", "496-0000")).toBe(true);
    expect(guardIn("Call (0161) 496-0000", "496-0000")).toBe(true);
    expect(guardIn("0161-496-0000", "0161-496")).toBe(true);
    expect(guardIn("0161-496-0000", "496-0000")).toBe(true);
  });

  it("guards year-prefixed part identifiers without hiding year ranges or dates", () => {
    expect(guardIn("Ref 2024-117.", "2024-117")).toBe(true);
    expect(guardIn("Years 2024-2025", "2024-2025")).toBe(false);
    expect(guardIn("Date 2024-08-09", "2024-08")).toBe(false);
  });

  it("does not swallow sentence punctuation or decimal ranges", () => {
    expect(guardIn("Ranges 1.5-2.5 apply.", "1.5-2.5")).toBe(false);
    expect(guardIn("History 1990-2024.", "1990-2024")).toBe(false);
  });
});

describe("isNumericRangeDash", () => {
  it("matches an en dash between digits with optional horizontal spaces", () => {
    expect(isNumericRangeDash("10–20", 2, 3)).toBe(true);
    expect(isNumericRangeDash("10 – 20", 3, 4)).toBe(true);
    expect(isNumericRangeDash("a – b", 2, 3)).toBe(false);
  });
});
