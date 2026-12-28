/** What the report leaves out, and scenarios it does not follow through (SB-7), given a true judge. */
import { describe, expect, it } from "vitest";
import { argumentOf, judge, sentTasks } from "../../../../helpers/judgedArgument";

const checksOf = async (...args: Parameters<typeof argumentOf>): Promise<string[]> =>
  (await argumentOf(...args)).report.findings.map(({ check }) => check);

const PLANTED = [
  ["I have not considered the condition of the roof.", "In my opinion the roof was badly built."],
  ["This report does not deal with the cost of the lift.", "I consider the lift cost too much."],
  ["The heating system is outside my instructions.", "In my view the heating system was unsafe."],
  ["I express no opinion on the drains.", "I conclude that the drains were blocked by roots."],
  ["My review is limited to the east wing.", "In my opinion the west wing was poorly built."],
] as const;

describe("an opinion on something the report leaves out", () => {
  it.each(PLANTED)("%s", async (limit, opinion) => {
    const lines = ["# 1. Scope", limit, "# 5. Opinion", opinion, "The survey took two days."];
    expect(await checksOf(lines, [["outside", limit, opinion]])).toContain("outsideScope");
    expect(await checksOf(lines)).not.toContain("outsideScope");
  });

  it("asks nothing where no limit is stated", async () => {
    const { provider, prompts } = judge([]);
    const lines = [
      "# 1. Scope",
      "I do not consider that the roof leaks.",
      "In my opinion the roof was sound.",
    ];
    await argumentOf(lines, [], { provider });
    expect(prompts.flatMap(sentTasks).map(({ relation }) => relation)).not.toContain("outside");
  });
});

describe("a scenario set out and not taken up", () => {
  const lines = [
    "# 3. Scenarios",
    "I have tested Scenarios A, B and C.",
    "# 4. Results",
    "Scenario A gives a delay of 10 days.",
    "Scenario B gives a delay of 14 days.",
  ];

  it("names the one with no result", async () => {
    const { report } = await argumentOf(lines);
    expect(
      report.findings.flatMap(({ check, headline }) =>
        check === "scenarioDropped" ? [headline] : [],
      ),
    ).toEqual(["Scenario C is named once and not taken up again"]);
  });

  it("stays quiet when each has a result, under a heading or in the text", async () => {
    expect(await checksOf([...lines, "Scenario C gives no delay."])).not.toContain(
      "scenarioDropped",
    );
    expect(await checksOf([...lines, "# Scenario C", "There is no delay."])).not.toContain(
      "scenarioDropped",
    );
  });

  it("says nothing when part of the report was not read", async () => {
    expect(await checksOf(lines, [], { complete: false })).not.toContain("scenarioDropped");
  });
});
