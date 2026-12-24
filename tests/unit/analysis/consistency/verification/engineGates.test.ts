/** The gates as `runConsistencyReview` applies them. */
import { describe, expect, it } from "vitest";
import type { LlmProvider } from "../../../../../src/ai/providers/LlmProvider";
import { runConsistencyReview } from "../../../../../src/analysis/consistency/indexedEngine";

const STATEMENTS = ["Site Diary 4 records flooding.", "Site Diary 4 records no flooding."];
const claimsFor = (qualified: boolean) =>
  JSON.stringify({
    claims: STATEMENTS.map((text, index) => ({
      ...(qualified ? { qualifiers: [{ text: `limit ${index}` }] } : {}),
      claimClass: "FACT_ASSERTION",
      speaker: { id: "party-author", name: "The Author" },
      adoptionStatus: "author_opinion",
      polarity: index === 0 ? "positive" : "negative",
      subjectIds: ["entity-works"],
      scope: { kind: "universal" },
      predicate: "the site diary recorded flooding",
      documentRefIds: ["Site Diary 4"],
      evidence: { paragraphId: `p-1-${index}`, exactText: text },
    })),
  });
const claims = claimsFor(false);

function deciderFor(overrides: Record<string, boolean | string>): LlmProvider {
  return {
    name: "decider",
    complete: async (request) => {
      const ids = [...request.prompt.matchAll(/^Question (\S+) \((?:binary|choice)\):/gm)];
      const answers = ids.map((match) => {
        const id = match[1] ?? "";
        const key = Object.keys(overrides).find((part) => id.includes(part));
        const fallback = id.includes("REFERENCE") ? "contradicts" : true;
        const answer = key === undefined ? fallback : overrides[key];
        return { questionId: id, answer, confidence: 0.95, reasoning: "scripted" };
      });
      return { text: JSON.stringify(answers), model: "decider-model" };
    },
  };
}

function general(confirmingModel: string, extracted = claims): LlmProvider {
  return {
    name: "general",
    complete: async (request) =>
      request.systemPrompt?.startsWith("You check") === true
        ? { text: '{"contradiction":"yes"}', model: confirmingModel }
        : { text: extracted, model: "extractor" },
  };
}

const run = (
  confirmingModel: string,
  overrides: Record<string, boolean | string> = {},
  check = "C8",
  extracted = claims,
) =>
  runConsistencyReview(
    {
      consistencyConsent: true,
      allowUnredacted: true,
      checks: [check],
      document: {
        revision: "r",
        text: `## Report\n\n${STATEMENTS.join("\n\n")}`,
        sections: ["Report"],
      },
    },
    { provider: general(confirmingModel, extracted), decisionProvider: deciderFor(overrides) },
  );

describe("engine verification wiring", () => {
  it.each([
    ["second-model", "second_model"],
    ["decider-model", "possible"],
  ])("grades a model conflict confirmed by %s as %s", async (model, tier) => {
    const report = await run(model);
    expect(report.issues.map((issue) => issue.verification?.tier)).toEqual([tier]);
    expect(report.coverage.unverifiedEvidence).toBe(0);
  });
});

describe("engine presentation wiring", () => {
  it("attaches a comparison view to a surfaced issue", async () => {
    const report = await run("second-model");
    expect(report.issues[0]?.comparison).toMatchObject({ verdictClass: "conflict" });
    expect(report.issues[0]?.coverageCategories).toBeUndefined();
  });

  it("tags a model conflict whose qualifications differ", async () => {
    const report = await run("second-model", {}, "C8", claimsFor(true));
    expect(report.issues[0]?.outcome).toBe("D-CONFLICT");
    expect(report.issues[0]?.coverageCategories).toEqual(["X6"]);
  });

  it("lists a difference it considered and did not raise", async () => {
    const report = await run("second-model", { TEMPORAL: false }, "C4");
    expect(report.issues).toEqual([]);
    expect(report.explained?.[0]?.reason).toContain("forecast");
  });
});
