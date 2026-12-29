/** Checks read from the words alone: sole cause, a result for every case, a document's status. */
import { describe, expect, it } from "vitest";
import { argumentOf, type TruePair } from "../../../../helpers/judgedArgument";

const findings = async (lines: readonly string[], pairs: readonly TruePair[] = []) =>
  (await argumentOf(lines, pairs)).report.findings;
const denialsOf = async (lines: readonly string[]) =>
  (await findings(lines))
    .filter(({ check }) => check === "denial")
    .map(({ places }) => places.map(({ text }) => text));

describe("a word-only finding and a model pair on the same paragraphs", () => {
  it("shows the word-only finding, whatever becomes of the model's", async () => {
    const sole = "The plumber was wholly responsible for all the damage.";
    const denial = "The plumber was not responsible for all the damage.";
    const split = "I attribute 6 rooms to the burst pipe and 3 to the roof.";
    const found = await findings([sole, `${denial} ${split}`], [["denies", denial, sole]]);
    expect(found.map(({ places }) => places.map(({ text }) => text))).toContainEqual([sole, split]);
  });
});

describe("one party alone, and a cause put on somebody else", () => {
  const sole =
    "The flood damage is the responsibility of the tenant alone, and no part of it can be put on the landlord.";
  const other = "Part of the flood damage arose from the landlord's failure to clear the gutter.";

  it("is set against a part put on the other", async () => {
    expect(await denialsOf([sole, "The house is old.", other])).toEqual([[sole, other]]);
  });

  it.each([
    "The builder alone caused the flood damage.",
    "The flood damage is the responsibility of the builder alone.",
  ])("reads another wording: %s", async (line) => {
    expect(await denialsOf([line, other])).toHaveLength(1);
  });

  it.each([
    [
      `The managing agent says that the flood damage is the responsibility of the tenant alone.`,
      other,
    ],
    [sole, `The tenant says that part of the flood damage arose from the landlord's neglect.`],
    [sole, "Part of the flood damage arose from the tenant's failure to close the valve."],
    ["The tenant alone had a key to the flat.", other],
    [sole, "Part of the fire damage arose from the landlord's failure to test the wiring."],
    [sole, "No part of the flood damage arose from the landlord's failure."],
    [`The letter reads “the flood damage is the responsibility of the tenant alone”.`, other],
  ])("is quiet: %s / %s", async (first, second) => {
    expect(await denialsOf([first, second])).toEqual([]);
  });

  it("reads six words between a share and what it goes to", async () => {
    const whole = "The plumber was wholly responsible for all the delay.";
    const split =
      "I attribute 7 calendar days of critical delay to the leak and 3 calendar days of critical delay to the frost.";
    expect(await denialsOf([whole, split])).toEqual([[whole, split]]);
  });
});

describe("a result said to hold in every case", () => {
  const general = "The repair takes 9 days, whatever view is taken of the access.";
  const night = "In the night-work case the repair takes 5 days.";

  it("is set against another figure for a named case", async () => {
    const found = await findings(["# 6. Programme", general, night]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      check: "denial",
      summary: expect.stringContaining("every case") as unknown,
    });
  });

  it.each([
    [general, "In the night-work case the repair takes 9 days."],
    [general, "In the night-work case the painting takes 5 days."],
    ["In any event I have not relied on it.", night],
    [general, "In this case the repair takes 5 days."],
    ["The repair takes 9 days.", night],
  ])("is quiet: %s / %s", async (first, second) => {
    expect(await denialsOf(["# 6. Programme", first, second])).toEqual([]);
  });

  it("is quiet across two sections", async () => {
    expect(await denialsOf(["# 6. Programme", general, "# 9. Costs", night])).toEqual([]);
  });
});

describe("the status of one document", () => {
  const agreed = "The agreed minutes of 4 March record the handover of the plant room.";

  it.each([
    [agreed, "The draft minutes of 4 March had not been approved."],
    [
      "The signed certificate dated 2 May was issued by the engineer.",
      "The certificate dated 2 May is still unsigned.",
    ],
    [
      "The approved drawing GA-12 shows the duct above the door.",
      "Drawing GA-12 was not approved.",
    ],
    [
      "The minutes of 4 March were approved.",
      "The same minutes are marked as an unapproved draft.",
    ],
  ])("is reported: %s / %s", async (first, second) => {
    expect(await denialsOf([first, "The site is in Leeds.", second])).toEqual([[first, second]]);
  });

  it.each([
    [agreed, "The draft minutes of 4 March were later agreed."],
    [agreed, "The draft minutes of 11 March had not been approved."],
    ["This final report replaces my draft report of 4 March.", "The work began on 9 April."],
    ["The agreed price was £900 on 4 March.", "The draft minutes of 4 March were circulated."],
    [agreed, "The claimant says that the draft minutes of 4 March had not been approved."],
    ["The agreed minutes record the handover.", "The draft minutes record a delivery."],
  ])("is quiet: %s / %s", async (first, second) => {
    expect(await denialsOf([first, second])).toEqual([]);
  });
});
