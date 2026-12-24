import { runToneReview } from "../../../../src/analysis/tone/toneEngine";
import type { ToneReport } from "../../../../src/analysis/tone/contracts/report";
import { makeStructureFixture } from "../../../helpers/structureFixture";
import { answerFor, scripted, sent } from "./model/scripted";
import { heading, paragraph, prose } from "./segment/segmentFixture";

export const ODD = "The delay was unquestionably caused by the contractor alone.";

/** A lead-in before the analysis window keeps offsets and window offsets apart. */
export async function toneReportFixture(): Promise<{
  report: ToneReport;
  fixture: ReturnType<typeof makeStructureFixture>;
}> {
  const titles = ["Background", "Methodology", "Analysis", "Findings", "Opinion", "Discussion"];
  const blocks = titles.flatMap((title, index) => [
    heading(`h${index}`, title),
    paragraph(`p${index}`, index === 4 ? `${ODD} ${prose(150, "odd")}` : prose(150, `w${index}`)),
  ]);
  const base = makeStructureFixture(blocks);
  const fixture = { ...base, analysisStart: base.fullText.indexOf("Methodology") };
  const provider = scripted((call) => {
    if (call.systemPrompt?.startsWith("You check") === true) {
      return JSON.stringify({
        results: [{ id: "c1", verdict: "confirmed", headline: "This opinion is stated firmly." }],
      });
    }
    return answerFor(sent(call), (segment) => ({
      T5: segment.text.startsWith(ODD)
        ? { strength: "categorical", c: "high", q: [ODD] }
        : { strength: "qualified", c: "high", q: [segment.text.slice(0, 40)] },
    }));
  });
  const report = await runToneReview(
    { toneReviewConsent: true, allowUnredacted: true, scope: "full", overlay: { profile: false } },
    {
      document: fixture,
      revision: "r1",
      provider,
      model: "m",
      stageTimeoutMs: 1_000,
      now: () => 0,
    },
  );
  return { report, fixture };
}
