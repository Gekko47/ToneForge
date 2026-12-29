/** A document linked by its code, a loss shared out, and the author's method. */
import { describe, expect, it } from "vitest";
import { argumentOf } from "../../../../helpers/judgedArgument";

const findings = async (lines: readonly string[]) => (await argumentOf(lines)).report.findings;
const denialsOf = async (lines: readonly string[]) =>
  (await findings(lines))
    .filter(({ check }) => check === "denial")
    .map(({ places }) => places.map(({ text }) => text));
const methodsOf = async (lines: readonly string[]) =>
  (await findings(lines)).filter(({ check }) => check === "method");

describe("two mentions of one document, linked by its code", () => {
  const listed = "PM-4 Minutes of the site meeting, 6 March 2023";
  const agreed = "The agreed minutes PM-4 record the change.";
  const draft = "The minutes of 6 March 2023 were still a draft.";

  it("takes the date listed beside the code", async () => {
    expect(await denialsOf([listed, agreed, draft])).toEqual([[agreed, draft]]);
  });

  it.each([
    [
      "are described as agreed",
      "The minutes PM-4 are described in Section 2 as agreed minutes.",
      draft,
    ],
    [
      "describes as draft",
      "The agreed minutes PM-4 record the change.",
      "Section 5 describes the same minutes as draft.",
    ],
  ])("reads another wording: %s", async (_name, first, second) => {
    expect(await denialsOf([listed, first, second])).toEqual([[first, second]]);
  });

  it.each([
    ["two meetings", [listed, agreed, "The minutes of 9 May 2023 were still a draft."]],
    [
      "a code listed with two dates",
      [listed, "PM-4 Minutes of the site meeting, 9 May 2023", agreed, draft],
    ],
    [
      "a draft later agreed",
      [listed, agreed, "The draft minutes of 6 March 2023 were later agreed."],
    ],
    [
      "a programme against minutes",
      [listed, agreed, "The programme of 6 March 2023 was still a draft."],
    ],
    [
      "a party's account",
      [listed, agreed, "The tenant says that the minutes of 6 March 2023 were still a draft."],
    ],
    [
      "a party describing them",
      [listed, agreed, "The claimant describes the same minutes as draft."],
    ],
    ["no line that gives a date", [agreed, draft]],
  ])("is quiet for %s", async (_name, lines) => {
    expect(await denialsOf(lines)).toEqual([]);
  });
});

describe("one party alone, and a loss named the sentence before", () => {
  const sole = "The delay is the responsibility of the builder alone.";
  const before = "Two events drove the critical path.";
  const part =
    "The first was the locked gate, which arose from the landlord's failure to give a key.";

  it("takes the loss from the sentence before, and reads the critical path as delay", async () => {
    expect(await denialsOf([sole, `${before} ${part}`])).toEqual([[sole, part]]);
  });

  it.each([
    "No part of it can fairly be laid at the door of the landlord.",
    "No part of it can properly be put on the landlord.",
  ])("reads another wording of the denial: %s", async (spared) => {
    const both = `${sole.slice(0, -1)}, and ${spared[0]?.toLowerCase()}${spared.slice(1)}`;
    expect(await denialsOf([both, `${before} ${part}`])).toEqual([[both, part]]);
  });

  it.each([
    ["a different loss before", [sole, `Two events caused the damage. ${part}`]],
    ["the loss in another paragraph", [sole, before, part]],
    ["two losses before", [sole, `Two events drove the delay and the damage. ${part}`]],
    ["a party's account", [sole, `${before} The tenant says that ${part.toLowerCase()}`]],
    ["no sole cause", [`${sole.replace("is the", "is not the")}`, `${before} ${part}`]],
    [
      "a cause spared of another",
      [`${sole.slice(0, -1)}, and no part of it can be put on the roofer.`, `${before} ${part}`],
    ],
  ])("is quiet for %s", async (_name, lines) => {
    expect(await denialsOf(lines)).toEqual([]);
  });
});

describe("the author's method, with words after the noun", () => {
  const applied = "I have applied an as-planned versus as-built comparison.";

  it.each(["shows", "demonstrates", "indicates", "confirms"])("reads one that %s", async (verb) => {
    const mine = `My time impact analysis of the two phases ${verb} this.`;
    expect(await methodsOf([applied, mine])).toHaveLength(1);
  });

  it.each([
    "My analysis of the claimant's time impact analysis shows errors.",
    "My time impact analysis, of the two phases shows this.",
    "My time impact analysis of the two phases. It shows this.",
    "My time impact analysis of the works used as a cross-check confirms this.",
    "My as-planned against as-built comparison of the two phases shows this.",
  ])("is quiet: %s", async (mine) => {
    expect(await methodsOf([applied, mine])).toEqual([]);
  });
});
