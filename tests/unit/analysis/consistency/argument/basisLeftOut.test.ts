/** What the report says of itself is not an opinion that needs a reason. */
import { describe, expect, it } from "vitest";
import { argumentOf } from "../../../../helpers/judgedArgument";

const noBasis = async (opinion: string) => {
  const { report } = await argumentOf([`~${opinion}`, "The site is in Leeds."]);
  return report.findings.filter(({ check }) => check === "noBasis").length;
};

describe("an opinion with no reason found", () => {
  it.each([
    "I understand that my duty to the Court overrides any obligation to those who instruct me.",
    "The lack of a response does not indicate my agreement with those points.",
    "The cost of the lift is recorded in one letter as £4,000 and in another as £5,000.",
    "Neither letter states whether the lift was tested.",
    "This report adopts neither figure.",
  ])("does not include: %s", async (text) => {
    expect(await noBasis(text)).toBe(0);
  });

  it("still includes a real opinion", async () => {
    expect(await noBasis("In my opinion the pump failed through lack of oil.")).toBe(1);
    expect(await noBasis("The programme was unrealistic from the start.")).toBe(1);
  });
});
