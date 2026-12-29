/** All of a loss given to one agent, and part of it given to another. */
import { describe, expect, it } from "vitest";
import { argumentOf } from "../../../../helpers/judgedArgument";

const denialsOf = async (lines: readonly string[]) =>
  (await argumentOf(lines)).report.findings
    .filter(({ check }) => check === "denial")
    .map(({ places }) => places.map(({ text }) => text));

const sole = "The joiner was wholly to blame for all of the delay.";

describe("all to one agent, part to another", () => {
  it.each([
    [sole, "Of the delay, 6 days are due to the joiner and 4 days to the glazier."],
    [sole, "Some of the delay resulted from the glazier's missed delivery."],
    [
      "The joiner caused the whole delay.",
      "The glazier is to blame for 4 of the 10 days of delay.",
    ],
    [
      "The delay was entirely down to the joiner.",
      "I assign 70% of the delay to the joiner and 30% to the glazier.",
    ],
    [
      "Only the joiner is responsible for the delay.",
      "The glazier's missed delivery added to the delay.",
    ],
    [
      "The joiner must take sole responsibility for the delay.",
      "The glazier contributed to the delay.",
    ],
    [
      "Nobody other than the joiner caused the delay.",
      "Four days of the delay were attributable to the glazier.",
    ],
    [
      "The sole cause of the damage was the split hose.",
      "The damage was caused in part by the split hose and in part by the blocked drain.",
    ],
    [
      "The damage arose solely from the split hose.",
      "Two things caused the damage: the split hose and the blocked drain.",
    ],
    [
      "None of the delay can be attributed to the glazier.",
      "The delay in June arose from the glazier's missed delivery.",
    ],
  ])("is reported: %s / %s", async (first, second) => {
    expect(await denialsOf([first, second])).toEqual([[first, second]]);
  });

  it.each([
    [
      "The joiner caused all of the delay in Zone A.",
      "I attribute 6 days of delay in Zone B to the joiner and 4 days to the glazier.",
    ],
    [
      sole.replace("delay", "delay to the stairs"),
      "The delay to the windows was due to the glazier's missed delivery.",
    ],
    [sole, "I attribute 6 days to the joiner's late order and 4 days to the joiner's rework."],
    [sole, "The delay was caused by the foreman's absence, for which the joiner answers."],
    [sole, "The cost arose from the glazier's choice of putty."],
    [sole, "The delay in Zone B was caused by the glazier's missed delivery."],
    [sole, "The joiner contributed to the delay."],
    [sole, "The delay was not caused by the glazier."],
    [
      "The joiner was not wholly to blame for all of the delay.",
      "Some of the delay resulted from the glazier's missed delivery.",
    ],
    [
      "The insurer agreed to pay the whole of the cost, which was caused solely by the storm.",
      "Part of the cost arose from the glazier's error.",
    ],
  ])("is quiet: %s / %s", async (first, second) => {
    expect(await denialsOf([first, second])).toEqual([]);
  });

  it("shows one contradiction once", async () => {
    const part = "Some of the delay resulted from the glazier's missed delivery.";
    const again = "The glazier contributed to the delay.";
    expect(await denialsOf([sole, part, again])).toEqual([[sole, part]]);
  });
});

describe("shares and lookalikes worded another way", () => {
  it("reads a loss apportioned between two", async () => {
    const split = "I apportion the delay equally between the joiner and the glazier.";
    expect(await denialsOf([sole, split])).toEqual([[sole, split]]);
  });

  it.each([
    [sole, "I gave 3 days of notice to the glazier about the delay."],
    [
      "The defect was caused solely by damp.",
      "The damp was caused partly by the roof and partly by the gutter.",
    ],
  ])("is quiet: %s / %s", async (first, second) => {
    expect(await denialsOf([first, second])).toEqual([]);
  });
});
