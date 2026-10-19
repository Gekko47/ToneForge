/**
 * `toWordRangeBounds` — the end-exclusive → `Range.set` inclusive translation.
 *
 * The defect it pins: a finding or change range is half-open `[start, end)`, but
 * `Range.set` reads `end` as the last character's position, so passing the
 * exclusive end selected one character too many (a finding on `"` highlighted
 * `"a`).
 */

import { describe, expect, it } from "vitest";
import { toWordRangeBounds } from "../../../../src/shared/office/officeHelpers";

describe("toWordRangeBounds", () => {
  it("makes a single-character span inclusive of that one character", () => {
    expect(toWordRangeBounds(10, 11)).toEqual({ start: 10, end: 10 });
  });

  it("shrinks a multi-character span's end by one", () => {
    expect(toWordRangeBounds(5, 15)).toEqual({ start: 5, end: 14 });
  });

  it("leaves a collapsed range (an insertion point) unchanged", () => {
    expect(toWordRangeBounds(7, 7)).toEqual({ start: 7, end: 7 });
  });
});
