/** A possibility the report sets out is not an assumption that something ought to rest on. */
import { expect, it } from "vitest";
import { argumentOf } from "../../../../helpers/judgedArgument";

it("asks what rests on an assumption, and not on a possibility", async () => {
  const assumed = "I have assumed that the kiln was dry.";
  const possible = "I have assumed that, if the kiln were moved, the work would end sooner.";
  const other = "The roof was tiled in June.";
  const { report } = await argumentOf([assumed, possible, other]);
  const dropped = report.findings.filter(({ check }) => check === "assumptionDropped");
  expect(dropped.map(({ places }) => places[0]?.text)).toEqual([assumed]);
});
