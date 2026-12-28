/** False alarms that real reports gave, in invented words, each beside a true slip. */
import { describe, expect, it } from "vitest";
import { REPORT, localTone } from "../../../../helpers/inventedTone";

const checks = (...lines: string[]): string[] =>
  localTone(lines).findings.map(({ check }) => check);

describe("plain uses of strong words", () => {
  it.each([
    "The plan is submitted to the board. It is submitted to the regulator each May.",
    "The table clearly details each payment.",
    "The board was told that the bid should be rejected.",
    "A plan would constitute a breach only in that event.",
    "The losses follow from alleged acts in breach of the lease.",
    "Interest should compensate for time.",
    "The works are legally mandated.",
    "The planner must pay close attention to the tide table.",
    "I gave a talk, The Harbour Court’s Shocking Interest in Quays.",
  ])("%s", (line) => {
    expect(checks("# Analysis", line)).toEqual([]);
  });

  it("still finds the same words used of the matter itself", () => {
    expect(checks("# Analysis", "The delay was shocking.")).toEqual(["advocacy"]);
    expect(checks("# Analysis", "The employer must pay the balance.")).toEqual(["legal"]);
  });

  it("still finds the claim an advocate would reject", () => {
    expect(checks("# Analysis", "The claim should be rejected.")).toEqual(["advocacy"]);
  });
});

describe("statements that are not verdicts", () => {
  it.each([
    "What is reasonable depends on the building.",
    "In such cases a lift may need to be appropriately placed.",
    "The court held that the choice was not unreasonable.",
    "We find that the loss was caused by the storm drain.",
    "The rate would be inadequate in a poor market.",
  ])("%s", (line) => {
    expect(checks(...REPORT, "# Analysis of the quay", line)).toEqual([]);
  });

  it("still asks about a bare verdict", () => {
    expect(
      checks(...REPORT, "# Analysis of the quay", "The supervision of the quay was inadequate."),
    ).toContain("opinionAsFact");
  });
});
