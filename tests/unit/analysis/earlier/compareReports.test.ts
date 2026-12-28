/** SB-22: a changed figure, date or conclusion is found, and rewording alone stays quiet. */
import { describe, expect, it } from "vitest";
import { compareReports } from "../../../../src/analysis/earlier/compareReports";
import {
  KEPT_BACK_CHANGES,
  KEPT_BACK_REWORDED,
  ONLY_REWORDED,
  PLANTED_CHANGES,
  type Changed,
} from "../../../fixtures/changedReports";
import { FINISHED_REPORTS } from "../../../fixtures/finishedReports";
import { inventedStructure } from "../../../helpers/inventedTone";

/** What both reports have in common, so that each sentence has others it could be taken for. */
const SHARED = [
  "# 1. Introduction",
  "I am a chartered surveyor and I was asked to report on the works.",
  "The works began on 6 January 2020 and cost £2.1 million.",
  "# 4. Opinion",
  "In my opinion the scaffolding was properly tied.",
];
const paragraphs = (lines: readonly string[]) =>
  lines.map((line) => ({ text: line.replace(/^# /, ""), heading: line.startsWith("# ") }));
const compare = (before: string, now: string | null) =>
  compareReports(
    paragraphs([...SHARED, before]),
    inventedStructure([...SHARED, ...(now === null ? [] : [now])]),
  );
const missed = (set: readonly Changed[]) =>
  set.flatMap(([kind, before, now]) => {
    const found = compare(before, now).changes.map((change) => change.kind);
    return found.length === 1 && found[0] === kind ? [] : [`${kind} (${found.join()}): ${before}`];
  });
const reported = (set: readonly (readonly [string, string])[]) =>
  set.flatMap(([before, now]) =>
    compare(before, now).changes.map(({ kind }) => `${kind}: ${before} > ${now}`),
  );

describe("a later report against an earlier one", () => {
  it("finds the planted changes", () => {
    expect(PLANTED_CHANGES).toHaveLength(30);
    expect(missed(PLANTED_CHANGES)).toEqual([]);
  });

  it("stays quiet when only the wording has changed", () => {
    expect(reported(ONLY_REWORDED)).toEqual([]);
  });

  it("finds a cause held more firmly, outside the opinion section", () => {
    const lines = (cause: string) => [
      "# 2. Analysis",
      `The late road ${cause} the delay to the slab.`,
    ];
    const { changes } = compareReports(
      paragraphs(lines("may have been one cause of")),
      inventedStructure(lines("is the most probable cause of")),
    );
    expect(changes.map(({ kind }) => kind)).toEqual(["firmness"]);
  });

  it("finds a changed figure when another sentence only refers to it", () => {
    const lines = (cost: string) => [
      "# 5. Conclusions",
      "In my opinion, the reasonable cost of the remedial work is as stated above.",
      "# 4. Opinion",
      `The reasonable cost of the remedial work is ${cost}.`,
    ];
    const { changes } = compareReports(
      paragraphs(["# 4. Opinion", "The reasonable cost of the remedial work is £398,000."]),
      inventedStructure(lines("£412,500")),
    );
    expect(changes).toMatchObject([{ kind: "figure", was: "£398,000", is: "£412,500" }]);
  });

  it.each([
    ["the joints were not sealed before the backfill was placed", ["conclusion"]],
    ["the piling punctured the membrane", []],
  ])("compares why a thing failed: because %s", (reason, kinds) => {
    const { changes } = compare(
      "In my opinion, the waterproofing failed because the membrane was punctured during piling.",
      `In my opinion, the waterproofing failed because ${reason}.`,
    );
    expect(changes.map(({ kind }) => kind)).toEqual(kinds);
  });

  it("counts a statement that is no longer there", () => {
    const { changes, missing } = compareReports(
      paragraphs(["# 3. Facts", "The gang had eleven men on the night shift."]),
      inventedStructure(["# 3. Facts", "Rain fell on two days in March."]),
    );
    expect(changes).toEqual([]);
    expect(missing).toBe(1);
  });

  it("shows both passages and what each one says", () => {
    const [change] = compare(
      "The late steel delayed the roof by 42 days.",
      "The late steel delayed the roof by 57 days.",
    ).changes;
    expect(change).toMatchObject({
      was: "42 days",
      is: "57 days",
      before: { section: "4. Opinion" },
      now: { text: "The late steel delayed the roof by 57 days.", section: "4. Opinion" },
    });
    expect(change?.now?.nodeId).not.toBe("");
  });

  it.each(Object.entries(FINISHED_REPORTS))(
    "finds nothing between %s and itself",
    (_name, lines) => {
      const read = lines.map((line) => line.replace(/^(?:Caption: |\| )/, ""));
      const { changes, same } = compareReports(paragraphs(read), inventedStructure(read));
      expect(changes).toEqual([]);
      expect(same).toBeGreaterThan(10);
    },
  );
});

describe("wording kept back from the comparison", () => {
  // The first run also missed the scour: "the cause of X was Y" was then read wrongly.
  it("records what it misses", () => {
    expect(missed(KEPT_BACK_CHANGES)).toMatchInlineSnapshot(`
      [
        "figure (): Half of the bricks had failed.",
        "date (figure): The last delivery reached the site on 2 October.",
        "conclusion (): In my opinion the design met the standard.",
        "conclusion (): In my view the delay was avoidable.",
        "firmness (conclusion): I am sure that the valve was shut.",
      ]
    `);
  });

  it("records what it reports for rewording alone", () => {
    expect(reported(KEPT_BACK_REWORDED)).toMatchInlineSnapshot(`[]`);
  });
});
