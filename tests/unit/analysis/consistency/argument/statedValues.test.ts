/** Two values for one thing, worded differently, through the whole Substance engine. */
import { describe, expect, it } from "vitest";
import type { LlmProvider } from "../../../../../src/ai/providers/LlmProvider";
import { runConsistencyReview } from "../../../../../src/analysis/consistency/indexedEngine";
import { judge, sentTasks, type TruePair } from "../../../../helpers/judgedArgument";
import { sentSection } from "../../../../helpers/promptData";

/** Reads every paragraph as a plain fact with no identifiers, as the live model did. */
function reviewer(pairs: readonly TruePair[]) {
  const { provider: judging } = judge(pairs);
  const asked: string[] = [];
  const provider: LlmProvider = {
    name: "general",
    complete: (request) => {
      if (request.prompt.includes('"relation"')) {
        sentTasks(request.prompt)
          .filter(({ relation }) => relation === "sameValue")
          .forEach(({ statement, options }) =>
            options.forEach(({ text }) => asked.push(`${text} | ${statement}`)),
          );
        return judging.complete(request);
      }
      const claims = sentSection(request.prompt).paragraphs.map(({ paragraphId, text }) => ({
        claimClass: "FACT_ASSERTION",
        predicate: text,
        speaker: { id: "expert", name: "Expert" },
        polarity: "positive",
        evidence: { paragraphId, exactText: text },
      }));
      return Promise.resolve({ text: JSON.stringify({ claims }), model: "general-1" });
    },
  };
  return { provider, asked };
}

async function review(lines: readonly string[], pairs: readonly TruePair[] = [], extra = {}) {
  const text = lines.join("\n\n");
  const { provider, asked } = reviewer(pairs);
  const report = await runConsistencyReview(
    {
      consistencyConsent: true,
      allowUnredacted: true,
      document: { revision: "r1", text, sections: [] },
      ...extra,
    },
    { provider, decisionProvider: provider },
  );
  return { report, asked, text };
}

const COST = ["The cost of the outfall is £318,000.", "Repairing the outfall would cost £381,000."];
const SAME_COST: TruePair = ["sameValue", "Repairing the outfall", "The cost of the outfall"];

describe("two values given for one thing", () => {
  it("does not take one end of a range, or of a sum, as the date a sentence gives", async () => {
    const shut = "The outfall was shut from 6 May through 14 May 2025.";
    const sum = "The outfall was shut for 9 days, counted as 15 May minus 6 May 2025.";
    expect((await review([shut, sum])).asked).toEqual([]);
  });

  it("reports figures worded differently, with both sentences exact", async () => {
    const { report, text } = await review(COST, [SAME_COST]);
    const [issue, ...more] = report.issues;
    expect(more).toEqual([]);
    expect(issue).toMatchObject({ checkId: "C2", evidence: { left: COST[0], right: COST[1] } });
    expect(text.slice(issue!.ranges!.left.start, issue!.ranges!.left.end)).toBe(COST[0]);
    expect(issue?.whyConfidence?.map(({ label }) => label)).toEqual([
      "Values incompatible",
      "Same event",
    ]);
  });

  it("never lets the model that judged the pair confirm it", async () => {
    const { report } = await review(COST, [SAME_COST]);
    expect(report.issues[0]?.verification?.tier).toBe("possible");
    expect(report.coverage.confirmationUnavailable).toBe(1);
  });

  it("reports dates as dates, and counts written as words", async () => {
    const dates = [
      "Completion was certified on 14 June 2022.",
      "Certified completion: 2 July 2022.",
    ];
    const counts = ["The survey used twelve boreholes.", "Fifteen boreholes were used for survey."];
    const found = await review(
      [...dates, ...counts],
      [
        ["sameValue", "Certified completion", "Completion was certified"],
        ["sameValue", "Fifteen", "twelve"],
      ],
    );
    expect(found.report.issues.map(({ checkId }) => checkId).sort()).toEqual(["C2", "C3"]);
  });

  it("shows a pair once when the denial check finds it too", async () => {
    const { report } = await review(COST, [
      SAME_COST,
      ["denies", "Repairing the outfall", "The cost of the outfall"],
    ]);
    expect(report.issues).toHaveLength(1);
    expect(report.argument?.findings.filter(({ check }) => check === "denial")).toEqual([]);
  });

  it("is silent when the AI says they are two things, or the check was not chosen", async () => {
    expect((await review(COST)).report.issues).toEqual([]);
    expect((await review(COST, [SAME_COST], { checks: ["C3"] })).report.issues).toEqual([]);
  });

  it.each([
    [
      "the same length",
      "The access road is 6.5 m wide.",
      "The width of the access road is 6,500 mm.",
    ],
    ["a rounding", "The claim for delay is £1.2 million.", "The delay claim comes to £1,204,300."],
    ["different kinds", "The access road is 6.5 m wide.", "The access road cost £40,000."],
    [
      "a party and the expert",
      "The delay to the road was 42 days.",
      "The Contractor says that the delay to the road was 90 days.",
    ],
    [
      "a question",
      "The delay to the road was 42 days.",
      "Whether the delay to the road was 57 days.",
    ],
  ])("does not even ask about %s", async (_why, first, second) => {
    expect((await review([first, second])).asked).toEqual([]);
  });
});
