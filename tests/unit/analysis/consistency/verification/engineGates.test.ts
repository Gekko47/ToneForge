/** The gates as `runConsistencyReview` applies them. */
import { describe, expect, it } from "vitest";
import type { LlmProvider } from "../../../../../src/ai/providers/LlmProvider";
import { runConsistencyReview } from "../../../../../src/analysis/consistency/indexedEngine";

const STATEMENTS = ["Site Diary 4 records flooding.", "Site Diary 4 records no flooding."];
const claims = JSON.stringify({
  claims: STATEMENTS.map((text, index) => ({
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

const decider: LlmProvider = {
  name: "decider",
  complete: async (request) => {
    const answers = [...request.prompt.matchAll(/^Question (\S+) \((?:binary|choice)\):/gm)].map(
      (match) => ({
        questionId: match[1],
        answer: (match[1] ?? "").includes("REFERENCE") ? "contradicts" : true,
        confidence: 0.95,
        reasoning: "scripted",
      }),
    );
    return { text: JSON.stringify(answers), model: "decider-model" };
  },
};

function general(confirmingModel: string): LlmProvider {
  return {
    name: "general",
    complete: async (request) =>
      request.systemPrompt?.startsWith("You check") === true
        ? { text: '{"contradiction":"yes"}', model: confirmingModel }
        : { text: claims, model: "extractor" },
  };
}

const run = (confirmingModel: string) =>
  runConsistencyReview(
    {
      consistencyConsent: true,
      allowUnredacted: true,
      checks: ["C8"],
      document: {
        revision: "r",
        text: `## Report\n\n${STATEMENTS.join("\n\n")}`,
        sections: ["Report"],
      },
    },
    { provider: general(confirmingModel), decisionProvider: decider },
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
