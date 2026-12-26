/** The argument checks on a long report: the computer's own time, and how much is sent (ADR-0189). */
import { describe, expect, it } from "vitest";
import { MAX_RELATION_TASKS } from "../../../src/analysis/consistency/argument/ask";
import { argumentOf, judge, sentTasks } from "../../helpers/judgedArgument";
import { TEN_QUESTIONS } from "../../fixtures/plantedArgument";

const THINGS = "roof wall floor drain beam window stair cable pump valve door gutter".split(" ");
const DONE =
  "was inspected,was repaired,had cracked,was replaced,was not sealed,may have failed".split(",");
const OWN = [
  "In my opinion the",
  "The",
  "The contractor says that the",
  "I have assumed that the",
  "The",
];

const WORDS_PER_LINE = 23;

function longReport(words: number): string[] {
  const pick = (list: readonly string[], at: number): string => list[at % list.length] ?? "";
  return [
    ...TEN_QUESTIONS.lines,
    ...Array.from({ length: Math.ceil(words / WORDS_PER_LINE) }, (_, index) => [
      ...(index % 40 === 0 ? [`# ${index / 40 + 6}. Part ${index / 40}`] : []),
      `${pick(OWN, index)} ${pick(THINGS, index * 5)} beside the ${pick(THINGS, index * 7)} in room ${index} ${pick(DONE, index)} during week ${index % 52} of the works at the northern building.`,
    ]).flat(),
  ];
}

describe("a 50,000-word report", () => {
  it("keeps within its limit and reports what it did not ask", async () => {
    const { provider, prompts } = judge([]);
    const started = performance.now();
    const { skipped } = await argumentOf(longReport(50_000), [], { provider });
    const ms = performance.now() - started;
    const asked = prompts.reduce((sum, prompt) => sum + sentTasks(prompt).length, 0);
    const characters = prompts.reduce((sum, prompt) => sum + prompt.length, 0);
    console.warn(
      `[argument-perf] ${ms.toFixed(0)} ms, ${prompts.length} requests, ${characters} characters, ${skipped} not asked`,
    );
    expect(asked).toBe(MAX_RELATION_TASKS);
    expect(skipped).toBeGreaterThan(0);
  }, 60_000);
});
