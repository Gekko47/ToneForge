/** A difference that rests on one reading of one passage is read again before it is raised. */
import { describe, expect, it } from "vitest";
import type { LlmRequest } from "../../../../../src/ai/providers/LlmProvider";
import { runToneReview } from "../../../../../src/analysis/tone/toneEngine";
import { makeStructureFixture } from "../../../../helpers/structureFixture";
import { answerFor, scripted, sent } from "../model/scripted";
import { heading, paragraph, prose } from "../segment/segmentFixture";

const HEADINGS = ["Background", "Methodology", "Analysis", "Findings", "Opinion", "Discussion"];
const ODD = "The delay was unquestionably caused by the contractor alone.";
const document = makeStructureFixture(
  HEADINGS.flatMap((title, index) => [
    heading(`h${index}`, title),
    paragraph(`p${index}`, index === 4 ? `${ODD} ${prose(150, "odd")}` : prose(150, `w${index}`)),
  ]),
);

/** `readings` is what the model says of the odd passage each time it is asked. */
async function review(readings: readonly (string | null)[]) {
  let reading = 0;
  const checked: LlmRequest[] = [];
  const provider = scripted((call) => {
    if (call.systemPrompt?.startsWith("You check") === true) {
      checked.push(call);
      return JSON.stringify({ results: [{ id: "c1", verdict: "confirmed" }] });
    }
    const segments = sent(call);
    const said = segments.some(({ text }) => text.startsWith(ODD))
      ? readings[Math.min(reading++, readings.length - 1)]
      : undefined;
    if (said === null) return "not json";
    return answerFor(segments, ({ text }) => ({
      T5: {
        strength: text.startsWith(ODD) ? said : "qualified",
        c: "high",
        q: [text.slice(0, 30)],
      },
    }));
  });
  const report = await runToneReview(
    {
      toneReviewConsent: true,
      allowUnredacted: true,
      scope: "full",
      overlay: { profile: false },
    },
    { document, revision: "r1", provider, model: "m", stageTimeoutMs: 1_000, now: () => 0 },
  );
  return { report, checked, firmness: report.issues.filter(({ dimension }) => dimension === "T5") };
}

describe("the second reading", () => {
  it("keeps a difference found twice", async () => {
    const { firmness, report } = await review(["categorical", "categorical"]);
    expect(firmness.map(({ severity }) => severity)).toEqual(["high"]);
    expect(report.coverage.complete).toBe(true);
  });

  it("drops one the second reading does not find, and counts it", async () => {
    const { firmness, report, checked } = await review(["categorical", "qualified"]);
    expect(firmness).toEqual([]);
    expect(checked).toEqual([]);
    expect(report.coverage.adjudicationsDismissed).toBe(1);
  });

  it("holds one at low, and says so, when the passage could not be read again", async () => {
    const { firmness, report, checked } = await review(["categorical", null]);
    expect(firmness.map(({ severity }) => severity)).toEqual(["low"]);
    expect(checked).toEqual([]);
    expect(report.coverage.complete).toBe(false);
    expect(report.coverage.limitations).toContainEqual({ code: "not_checked_again", count: 1 });
  });
});
