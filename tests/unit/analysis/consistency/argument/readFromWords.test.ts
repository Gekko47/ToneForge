/** A finding read from the words is not removed by one "no". */
import { describe, expect, it } from "vitest";
import type { LlmProvider } from "../../../../../src/ai/providers/LlmProvider";
import {
  confirmFindings,
  MOST_CONFIRMED,
} from "../../../../../src/analysis/consistency/argument/confirmFindings";
import {
  ArgumentFindingSchema,
  type ArgumentFinding,
} from "../../../../../src/analysis/consistency/contracts/argument";
import { argumentOf } from "../../../../helpers/judgedArgument";

const answering = (verdict: string): LlmProvider => ({
  name: "openrouter",
  complete: () =>
    Promise.resolve({ text: JSON.stringify({ contradiction: verdict }), model: "maker-g/writer" }),
});
const context = (verdict: string) => ({
  provider: answering(verdict),
  model: "maker-g/writer",
  adjudicator: { provider: "openrouter", model: "maker-d/decider" },
});

const finding = (readFrom?: "words", index = 0): ArgumentFinding => ({
  key: `k${index}`,
  check: "denial",
  priority: "high",
  headline: "Two places say different things",
  summary: "These two statements do not seem able to be right together.",
  whyItMatters: "The reader cannot tell which you rely on.",
  places: [
    { text: `A ${index}.`, section: "", start: 0, end: 1 },
    { text: `B ${index}.`, section: "", start: 2, end: 3 },
  ],
  ...(readFrom === undefined ? {} : { readFrom }),
});

describe("a finding read from the words", () => {
  it.each(["no", "unclear"])("is kept, lowered and marked on %j", async (verdict) => {
    const { findings } = await confirmFindings([finding("words")], context(verdict));
    expect(findings).toEqual([
      expect.objectContaining({ priority: "medium", unconfirmed: true, readFrom: "words" }),
    ]);
  });

  it("is left as it is when the second model agrees", async () => {
    const { findings } = await confirmFindings([finding("words")], context("yes"));
    expect(findings).toEqual([finding("words")]);
  });

  it.each(["no", "unclear"])("does not keep one that rests on a model: %j", async (verdict) => {
    const { findings } = await confirmFindings([finding()], context(verdict));
    expect(findings).toEqual([]);
  });

  it("is not left out past the limit, and not counted as skipped", async () => {
    const many = [
      ...Array.from({ length: MOST_CONFIRMED }, (_, index) => finding(undefined, index)),
      finding("words", MOST_CONFIRMED),
    ];
    const { findings, skipped } = await confirmFindings(many, context("yes"));
    expect(findings).toHaveLength(MOST_CONFIRMED + 1);
    expect(skipped).toBe(0);
  });

  it("is read from an older stored report without the new fields", () => {
    const { readFrom: _from, ...old } = finding("words");
    expect(ArgumentFindingSchema.parse(old)).toEqual(old);
    expect(ArgumentFindingSchema.parse({ ...old, readFrom: "words", unconfirmed: true })).toEqual({
      ...old,
      readFrom: "words",
      unconfirmed: true,
    });
  });
});

describe("which findings are read from the words", () => {
  const readFromOf = async (lines: readonly string[]) =>
    (await argumentOf(lines)).report.findings.map(({ check, readFrom }) => [check, readFrom]);

  it.each([
    [
      "a sole cause",
      "denial",
      [
        "The plumber was wholly responsible for all the delay.",
        "I attribute 7 days of delay to the leak and 3 days of delay to the frost.",
      ],
    ],
    [
      "a result for every case",
      "denial",
      [
        "The repair takes 9 days, whatever view is taken of the access.",
        "In the night-work case the repair takes 5 days.",
      ],
    ],
    [
      "a document in two states",
      "denial",
      [
        "The agreed minutes of 4 March record the handover.",
        "The draft minutes of 4 March had not been approved.",
      ],
    ],
    [
      "two methods",
      "method",
      ["I have applied a collapsed as-built analysis.", "My time impact analysis shows this."],
    ],
    [
      "a method called one thing and working another",
      "method",
      [
        "The method is described as a time impact analysis, but the working used a collapsed as-built analysis.",
      ],
    ],
  ])("includes %s", async (_name, check, lines) => {
    expect(await readFromOf(lines)).toContainEqual([check, "words"]);
  });

  it("does not include a pair only a model named", async () => {
    const { report } = await argumentOf(
      ["The flat was open.", "The flat was not open."],
      [["denies", "not open", "was open"]],
    );
    expect(report.findings.map(({ readFrom }) => readFrom)).toEqual([undefined]);
  });
});
