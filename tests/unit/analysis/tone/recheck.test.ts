import { describe, expect, it } from "vitest";
import { createToneModelCache } from "../../../../src/analysis/tone/model/cache";
import { recheckTone } from "../../../../src/analysis/tone/recheck";
import { runToneReview } from "../../../../src/analysis/tone/toneEngine";
import { makeStructureFixture } from "../../../helpers/structureFixture";
import { answerFor, scripted, sent } from "./model/scripted";
import { heading, paragraph, prose } from "./segment/segmentFixture";
import { ODD } from "./reportFixture";

const TITLES = ["Background", "Methodology", "Analysis", "Findings", "Opinion", "Discussion"];
const REQUEST = {
  toneReviewConsent: true,
  allowUnredacted: true,
  scope: "full",
  overlay: { profile: false },
};

function documentWith(opinion: string) {
  return makeStructureFixture(
    TITLES.flatMap((title, index) => [
      heading(`h${index}`, title),
      paragraph(`p${index}`, index === 4 ? opinion : prose(150, `w${index}`)),
    ]),
  );
}

async function setup() {
  const provider = scripted((call) =>
    call.systemPrompt?.startsWith("You check") === true
      ? JSON.stringify({ results: [{ id: "c1", verdict: "confirmed" }] })
      : answerFor(sent(call), (segment) => ({
          T5: segment.text.includes("unquestionably")
            ? { strength: "categorical", c: "high", q: ["unquestionably"] }
            : { strength: "qualified", c: "high", q: [segment.text.slice(0, 40)] },
        })),
  );
  const base = {
    provider,
    model: "m",
    stageTimeoutMs: 1_000,
    now: () => 0,
    cache: createToneModelCache(() => 0),
  };
  const previous = await runToneReview(REQUEST, {
    ...base,
    document: documentWith(`${ODD} ${prose(150, "odd")}`),
    revision: "r1",
  });
  const recheck = (opinion: string) =>
    recheckTone(REQUEST, {
      ...base,
      document: documentWith(opinion),
      revision: "r2",
      previous,
      changedNodeIds: new Set(["p4"]),
    });
  return { provider, previous, recheck };
}

describe("recheckTone", () => {
  it("sends only the edited passage and marks a vanished difference fixed", async () => {
    const { provider, previous, recheck } = await setup();
    const before = provider.requests.length;
    const result = await recheck(prose(150, "fixed"));
    const sentNow = provider.requests.slice(before);
    expect(sentNow).toHaveLength(1);
    expect(sent(sentNow[0]!)).toHaveLength(1);
    expect(result.report.issues.filter((issue) => issue.dimension === "T5")).toEqual([]);
    expect(result.fixedIssueIds).toContain(
      previous.issues.find((issue) => issue.dimension === "T5")!.id,
    );
  });

  it("keeps the id of a difference that still shows", async () => {
    const { previous, recheck } = await setup();
    const result = await recheck(`${ODD} ${prose(150, "reworded")}`);
    const id = previous.issues.find((issue) => issue.dimension === "T5")!.id;
    expect(result.report.issues.map((issue) => issue.id)).toContain(id);
    expect(result.fixedIssueIds).not.toContain(id);
  });
});
