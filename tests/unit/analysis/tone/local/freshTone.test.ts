/** How far the local Tone checks reach beyond the sentences they were written with. */
import { describe, expect, it } from "vitest";
import {
  SECOND_TONE_CORRECT,
  SECOND_TONE_SLIPS,
  SEEN_TONE_CORRECT,
  SEEN_TONE_SLIPS,
} from "../../../../fixtures/freshTone";
import {
  HELD_BACK_TONE_CORRECT,
  HELD_BACK_TONE_SLIPS,
} from "../../../../fixtures/freshToneHeldBack";
import { localTone } from "../../../../helpers/inventedTone";

const checks = (lines: readonly string[]) => [
  ...new Set(localTone(lines).findings.map(({ check }) => check)),
];

describe("slips in fresh wording", () => {
  it.each(
    [...SEEN_TONE_SLIPS, ...SECOND_TONE_SLIPS, ...HELD_BACK_TONE_SLIPS].map(
      (slip) => [slip.check, slip.lines.at(-1), slip] as const,
    ),
  )("%s: %s", (check, _line, { lines, found }) => {
    expect(checks(lines).includes(check)).toBe(found);
  });
});

describe("correct passages in fresh wording", () => {
  it.each(
    [...SEEN_TONE_CORRECT, ...SECOND_TONE_CORRECT, ...HELD_BACK_TONE_CORRECT].map(
      (lines) => [lines.at(-1), lines] as const,
    ),
  )("%s", (_line, lines) => {
    expect(localTone(lines).findings.map(({ check, places }) => [check, places[0]?.text])).toEqual(
      [],
    );
  });
});
