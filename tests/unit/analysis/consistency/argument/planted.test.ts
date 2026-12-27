import { describe, expect, it } from "vitest";
import {
  DENIAL_LOOK_ALIKES,
  PLANTED_ASSUMPTIONS,
  PLANTED_DELAY,
  PLANTED_DENIALS,
  PLANTED_NO_BASIS,
  PLANTED_STRENGTHS,
  PLANTED_VERSIONS,
  TEN_QUESTIONS,
  type PlantedArgument,
} from "../../../../fixtures/plantedArgument";
import { argumentOf } from "../../../../helpers/judgedArgument";

const GROUPS: Readonly<Record<string, readonly PlantedArgument[]>> = {
  "SB-5 denials": PLANTED_DENIALS,
  "SB-15 opinions with no reason": PLANTED_NO_BASIS,
  "SB-16 assumptions": PLANTED_ASSUMPTIONS,
  "SB-17 firmness": PLANTED_STRENGTHS,
  "SB-19 delay": PLANTED_DELAY,
  "SB-21 disputed facts": PLANTED_VERSIONS,
};

describe.each(Object.entries(GROUPS))("%s, given a true judge", (_name, cases) => {
  it.each(cases.map((entry) => [`${entry.check}: ${entry.lines.at(-1)}`, entry] as const))(
    "%s",
    async (_title, { check, found, lines, pairs }) => {
      const { report } = await argumentOf(lines, pairs);
      expect(report.findings.some((finding) => finding.check === check)).toBe(found);
    },
  );
});

describe("SB-14 questions, given a true judge", () => {
  it("names the two with no answer and not the eight that have one", async () => {
    const { report } = await argumentOf(TEN_QUESTIONS.lines, TEN_QUESTIONS.pairs);
    expect(report.questions).toHaveLength(10);
    const missing = report.findings.filter(({ check }) => check === "unanswered");
    expect(missing.map(({ places }) => places[0]?.text)).toEqual([
      expect.stringContaining("2019"),
      expect.stringContaining("insurer"),
    ]);
  });
});

describe("the sentence that introduces the questions", () => {
  it.each([
    ["I have been instructed to answer two questions.", 1],
    ["I was asked to address the following issues.", 1],
    ["I have been asked to answer the question of who caused the delay.", 2],
  ])("%s", async (line, count) => {
    const { report } = await argumentOf(
      [
        "# 1. Instructions",
        line,
        "What caused the delay to the slab?",
        "# 2. Opinion",
        "In my opinion rain did.",
      ],
      [],
    );
    expect(report.questions).toHaveLength(count);
  });
});

describe("statements that only look like denials", () => {
  it.each(DENIAL_LOOK_ALIKES)("%s / %s", async (first, second) => {
    const { report } = await argumentOf(["# 3. Facts", first, "# 6. Findings", second]);
    expect(report.findings.filter(({ check }) => check === "denial")).toEqual([]);
  });
});
