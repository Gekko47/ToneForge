/** Two places that cannot both be right, whatever they are about. */
import { describe, expect, it } from "vitest";
import type { LlmProvider } from "../../../../../src/ai/providers/LlmProvider";
import { compareStatements } from "../../../../../src/analysis/consistency/argument/compareStatements";
import {
  confirmFindings,
  MOST_CONFIRMED,
} from "../../../../../src/analysis/consistency/argument/confirmFindings";
import type { ArgumentFinding } from "../../../../../src/analysis/consistency/contracts/argument";
import { buildExtractionBatches } from "../../../../../src/analysis/consistency/extraction";
import { decisionProvider } from "../../../../helpers/decisionProvider";
import { argumentOf } from "../../../../helpers/judgedArgument";

const STEEL = "The flue is made of stainless steel.";
const MILD = "The flue is a mild steel tube.";
const REPORT = [STEEL, "The boiler house is to the east of the hotel.", MILD];

/** Says yes to a clash when both named sentences are in front of it. */
const clashing = (one: string, other: string, model?: string) =>
  decisionProvider((name, { instructions }, { prompt }) => {
    if (!instructions.includes("cannot both be true")) return 0;
    const [statement = "", options = ""] = prompt.split("OPTIONS:");
    const line = options.split("\n").find((entry) => entry.startsWith(`${name.slice(1)}. `)) ?? "";
    return (statement.includes(one) && line.includes(other)) ||
      (statement.includes(other) && line.includes(one))
      ? 0.95
      : 0;
  }, model);

const general = (verdict: string, model = "maker-g/writer") => {
  const prompts: string[] = [];
  const provider: LlmProvider = {
    name: "openrouter",
    complete: ({ prompt }) => {
      prompts.push(prompt);
      return Promise.resolve({ text: verdict, model });
    },
  };
  return { prompts, provider };
};

const placesOf = (findings: readonly ArgumentFinding[]) =>
  findings.map(({ places }) => places.map(({ text }) => text));

describe("two places that say different things", () => {
  it("are found when a decision model compares them, first place first", async () => {
    const { report } = await argumentOf(REPORT, [], { provider: clashing(STEEL, MILD) });
    expect(placesOf(report.findings)).toEqual([[STEEL, MILD]]);
    expect(report.findings[0]?.headline).toBe("Two places say different things");
  });

  it("does not take what was planned as denied by what happened, whatever the model says", async () => {
    const planned = "The agreed opening date for the hotel was 4 May 2020.";
    const actual = "The hotel was not open on 4 May 2020 or on the next day.";
    const { report } = await argumentOf([planned, actual], [["denies", actual, planned]]);
    expect(report.findings).toEqual([]);
    const { report: asked } = await argumentOf([planned, actual], [], {
      provider: clashing(planned, actual),
    });
    expect(asked.findings).toEqual([]);
    const again = "The agreed opening date for the hotel was not 4 May 2020.";
    const { report: two } = await argumentOf([planned, again], [["denies", again, planned]]);
    expect(two.findings).toHaveLength(1);
  });

  it("does not take what ought to have happened as denied by what did", async () => {
    const did = "The log of 4 May 2020 does not mention any rust on the hull.";
    const duty = "The rust on the hull should have been found on 4 May 2020.";
    const { report } = await argumentOf([did, duty], [["denies", did, duty]]);
    expect(report.findings.filter(({ check }) => check === "denial")).toEqual([]);
    const other = "The rust on the hull should not have been found on 4 May 2020.";
    const { report: two } = await argumentOf([duty, other], [["denies", other, duty]]);
    expect(two.findings.filter(({ check }) => check === "denial")).toHaveLength(1);
  });

  it("are shown once when the report repeats them the other way round", async () => {
    const { report } = await argumentOf([...REPORT, STEEL], [], {
      provider: clashing(STEEL, MILD),
    });
    expect(report.findings).toHaveLength(1);
  });

  it("are not looked for by a general model, which would be slow and costly", async () => {
    const { prompts, provider } = general(JSON.stringify({ results: [] }));
    await argumentOf(REPORT, [], { provider });
    expect(prompts.join("\n")).not.toContain('"clashes"');
  });

  it.each([
    ["the court", "The court concluded that the flue is a mild steel tube."],
    ["a named court", "The Supreme Court held that the flue is a mild steel tube."],
    ["a named person", "According to Hale, the flue is a mild steel tube."],
    ["a party", "The tenant says that the flue is a mild steel tube."],
  ])("keeps the expert's words apart from those of %s", async (_who, theirs) => {
    const { report } = await argumentOf([STEEL, theirs], [], {
      provider: clashing(STEEL, theirs),
    });
    expect(report.findings).toEqual([]);
  });
});

describe("the second opinion on them", () => {
  const review = (verdict: string, extra: { model?: string } = {}) => {
    const second = general(verdict, extra.model);
    return {
      prompts: second.prompts,
      result: compareStatements(
        {
          batches: buildExtractionBatches({
            revision: "r1",
            text: REPORT.join("\n\n"),
            sections: [],
          }),
          claims: [],
          questions: [],
          notes: [],
          complete: true,
        },
        {
          general: { provider: second.provider, model: extra.model ?? "maker-g/writer" },
          second: { provider: clashing(STEEL, MILD), model: "maker-d/decider" },
          includeRawText: true,
          already: [],
          checks: [],
          normalised: [],
        },
      ),
    };
  };
  const agrees = JSON.stringify({ contradiction: "yes" });
  const denies = JSON.stringify({ contradiction: "no" });

  it("keeps a pair the other maker's model agrees with", async () => {
    const { prompts, result } = review(agrees);
    expect(placesOf((await result).report.findings)).toEqual([[STEEL, MILD]]);
    expect(prompts).toHaveLength(1);
  });

  it("leaves out a pair it does not agree with", async () => {
    expect((await review(denies).result).report.findings).toEqual([]);
  });

  it("asks nobody from the same maker, and keeps the one answer", async () => {
    const { prompts, result } = review(denies, { model: "maker-d/writer" });
    expect((await result).report.findings).toHaveLength(1);
    expect(prompts).toHaveLength(0);
  });

  it("counts those past its limit and does not show them unchecked", async () => {
    const { provider } = general(agrees);
    const many = Array.from({ length: MOST_CONFIRMED + 3 }, (_, index) => ({
      key: `k${index}`,
      check: "denial",
      places: [
        { text: `A ${index}.`, section: "", start: 0, end: 1 },
        { text: `B ${index}.`, section: "", start: 2, end: 3 },
      ],
    })) as unknown as ArgumentFinding[];
    const { findings, skipped } = await confirmFindings(many, {
      provider,
      model: "maker-g/writer",
      adjudicator: { provider: "openrouter", model: "maker-d/decider" },
    });
    expect(findings).toHaveLength(MOST_CONFIRMED);
    expect(skipped).toBe(3);
  });
});
