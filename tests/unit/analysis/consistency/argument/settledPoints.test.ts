/** Windows, labels, parts, scenarios, method, sole cause and questions left open. */
import { describe, expect, it } from "vitest";
import { relatedIn } from "../../../../../src/analysis/consistency/argument/related";
import { reportSentences } from "../../../../../src/analysis/consistency/argument/sentences";
import { planStatedValues } from "../../../../../src/analysis/consistency/argument/statedValues";
import { buildExtractionBatches } from "../../../../../src/analysis/consistency/extraction";
import { claim } from "../../../../fixtures/consistencyClaims";
import { argumentOf, judge, sentTasks, type TruePair } from "../../../../helpers/judgedArgument";

const findings = async (lines: readonly string[], pairs: readonly TruePair[] = []) =>
  (await argumentOf(lines, pairs)).report.findings;
const checksOf = async (...args: Parameters<typeof findings>) =>
  (await findings(...args)).map(({ check }) => check);

const asked = async (lines: readonly string[], relation: string) => {
  const { provider, prompts } = judge([]);
  await argumentOf(lines, [], { provider });
  return prompts.flatMap(sentTasks).filter((task) => task.relation === relation);
};

/** The pairs put forward as two values of one thing, each paragraph read as a plain fact. */
function valueTasks(lines: readonly string[]) {
  const text = lines.join("\n\n");
  const batches = buildExtractionBatches({ revision: "r1", text, sections: [] });
  // One claim for each sentence, quoting it, as the reading of a report gives.
  const claims = reportSentences(batches, []).map(
    ({ paragraphId, text: exactText, start: startOffset, end: endOffset }) =>
      claim({
        evidence: { ...claim().evidence, paragraphId, exactText, startOffset, endOffset },
      }),
  );
  const sentences = reportSentences(batches, claims);
  return planStatedValues(
    {
      sentences,
      related: relatedIn(sentences),
      questions: [],
      notes: [],
      complete: true,
      asksFreely: true,
    },
    [],
  ).tasks;
}
const optionsOf = (lines: readonly string[]): string[] =>
  valueTasks(lines).flatMap(({ options }) => options);

describe("windows that add up", () => {
  const delay = (first: string) => [
    "# 5. Delay",
    first,
    "The 5-day slip was due to snow.",
    "Window 2 lost 8 days.",
    "Window 3 lost 4 days.",
    "The total delay is 17 days.",
  ];

  it("says nothing when a window's length was not read", async () => {
    expect(await checksOf(delay("Window 1 ran from March to April."))).not.toContain("windows");
  });

  it("still adds them when every one was read", async () => {
    expect(await checksOf(delay("Window 1 lost 3 days."))).toContain("windows");
  });
});

describe("numbers and dates that say nothing", () => {
  it("does not take an item's number as a value", () => {
    const lines = ["Item 12: the door hinge is worn.", "Item 19: the door hinge is worn."];
    expect(valueTasks(lines)).toEqual([]);
    const bare = ["12: the door hinge is worn.", "19: the door hinge is worn."];
    expect(valueTasks(bare)).toEqual([]);
  });

  it("keeps a money figure that stands before a colon", () => {
    const lines = [
      "The bakery lease fee of £400: paid for the shop.",
      "The bakery lease fee was £450 for the shop.",
    ];
    expect(valueTasks(lines)).toHaveLength(1);
  });

  it("does not count the names of containers", () => {
    const lines = [
      "The lease register dates the licence 3 May.",
      "The deed register dates the mortgage 5 May.",
    ];
    expect(valueTasks(lines)).toEqual([]);
  });

  it("compares a summary's figure with the report's own", () => {
    const body = "The lift was out of service for 9 days.";
    const summary = "The closing summary says the lift was out of service for 12 days.";
    expect(optionsOf([body, summary])).toEqual([body]);
  });

  it("compares what is called the same thing", () => {
    const signed = "The lease was signed on 3 May.";
    const dated = "The same lease is dated 5 May in the schedule.";
    expect(optionsOf([signed, dated])).toEqual([signed]);
  });

  it("reads the sentence before when the date is not said", () => {
    const line =
      "The bakery lease was signed on 3 May 2020. The covering letter gives the date as 5 June 2020 for that bakery lease.";
    expect(valueTasks([line])[0]?.statement).toBe(line);
  });
});

describe("parts, scenarios and settled points", () => {
  const whole = "The school roof works took 7 weeks.";
  const part = "The school roof works took 4 weeks.";

  it("does not put a part against its total", () => {
    const sum = "The roof took 4 weeks and the walls 3, 7 weeks in all.";
    expect(optionsOf([part, whole])).toEqual([part]);
    expect(optionsOf([part, whole, sum])).toEqual([]);
  });

  it("reads 'of which' as a part and its total", () => {
    const lines = [
      "The lift repairs at the school cost £900.",
      "The lift repairs at the school cost £300.",
    ];
    expect(optionsOf(lines)).toHaveLength(1);
    expect(optionsOf([...lines, "The repairs cost £900, of which £300 was labour."])).toEqual([]);
  });

  it("does not put two named scenarios against each other", () => {
    const a = "Option A allows 6 weeks for the roof.";
    expect(optionsOf([a, "Option B allows 9 weeks for the roof."])).toEqual([]);
    expect(
      optionsOf(["Case 1 allows 6 weeks for the roof.", "Case 2 allows 9 weeks for the roof."]),
    ).toEqual([]);
    expect(optionsOf([a, "Option A allows 8 weeks for the roof."])).toEqual([a]);
    expect(optionsOf([a, "The programme allows 8 weeks for the roof."])).toEqual([a]);
  });

  it("does not offer a point the report has settled as a denial", async () => {
    const first = "The surveyor visit to the bakery was on 3 May.";
    const settled =
      "The visit to the bakery on 9 May does not conflict with that; these are two separate surveyor visits, not two dates for one.";
    expect(await asked([first, settled], "denies")).toEqual([]);
    expect(optionsOf([first, settled])).toEqual([]);
    const open = "The surveyor visit to the bakery was not on 3 May.";
    expect(await asked([first, open], "denies")).not.toEqual([]);
  });
});

describe("the method", () => {
  it("reports one sentence that names one method and works by another", async () => {
    const [found] = await findings([
      "The method is described as a collapsed as-built analysis, but the calculations follow the longest path.",
    ]);
    expect(found?.headline).toBe("Two methods named: collapsed as-built and longest path analysis");
  });

  it.each([
    "I considered a time impact analysis but used a windows analysis.",
    "The other expert used a time impact analysis, whereas I used a windows analysis.",
    "The method is described as a windows approach, but the calculations follow the windows method.",
  ])("is quiet: %s", async (line) => {
    expect(await checksOf([line])).not.toContain("method");
  });

  it("reads what an analysis is based on as the method used", async () => {
    const lines = [
      "This delay analysis is based on the windows approach.",
      "My collapsed as-built analysis gives a delay of 31 days.",
    ];
    expect(await checksOf(lines, [["method", "windows approach", "collapsed"]])).toContain(
      "method",
    );
  });
});

describe("one cause for all of it", () => {
  const sole = "The summary says the plumber was wholly responsible for all the damage.";
  const split = "I attribute 6 rooms to the burst pipe and 3 to the roof.";

  it("is set against a division between causes", async () => {
    const [found] = await findings([sole, "The house is old.", split]);
    expect(found).toMatchObject({ check: "denial", headline: "Two places say different things" });
    expect(found?.places.map(({ text }) => text)).toEqual([sole, split]);
  });

  it.each([
    ["The plumber was wholly responsible for the first leak.", split],
    ["The tenant says the plumber was wholly responsible for all the damage.", split],
    ["The plumber was not wholly responsible for all the damage.", split],
    [sole, "I attribute 6 rooms to the burst pipe."],
    [sole, "I attribute 6 days to the burst pipe and 3 days to the roof."],
    [sole, "I attribute 6 days of delay to the burst pipe and 3 days of delay to the roof."],
  ])("is quiet: %s / %s", async (first, second) => {
    expect(await checksOf([first, second])).not.toContain("denial");
  });
});

describe("a question the report says is open", () => {
  const report = (question: string, statement: string) => [
    "# 2. Questions",
    question,
    "# 5. Opinion",
    "In my opinion the repair cost £900.",
    statement,
  ];
  const answered: readonly TruePair[] = [["answers", "repair cost", "£900"]];
  const run = async (question: string, statement: string) =>
    (await argumentOf(report(question, statement), answered)).report;

  it.each([
    ["(Q3) What did the repair cost?", "Question 3 remains unanswered."],
    ["Issue 3: What did the repair cost?", "Issue 3 is partly unanswered."],
    ["(3) What did the repair cost?", "There is no separate answer to Question 3."],
  ])("%s", async (question, statement) => {
    const found = await run(question, statement);
    expect(found.questions[0]).toMatchObject({ state: "notFound" });
    expect(found.questions[0]?.answers).toHaveLength(1);
    const [finding] = found.findings.filter(({ check }) => check === "unanswered");
    expect(finding?.headline).toBe("The report says this question is not fully answered");
    expect(finding?.places.map(({ text }) => text)).toEqual([question, statement]);
  });

  it.each([
    "Q3 is answered in Section 6.",
    "Q3 could not be answered until the tests were done.",
    "Question 4 remains unanswered.",
    "Issue 3 remains unanswered.",
  ])("is quiet: %s", async (statement) => {
    const found = await run("(Q3) What did the repair cost?", statement);
    expect(found.questions[0]?.state).toBe("answered");
  });
});
