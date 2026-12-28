/**
 * Tone with a decision model, from the document to the findings.
 *
 * The answers are scripted, so this shows what the code does with them and nothing about
 * how well a real model judges.
 */
import { describe, expect, it } from "vitest";
import { createToneModelCache } from "../../src/analysis/tone/model/cache";
import {
  runToneReview,
  ToneConsentError,
  type ToneReviewOptions,
} from "../../src/analysis/tone/toneEngine";
import { decisionProvider, type DecisionScript } from "../helpers/decisionProvider";
import { makeStructureFixture } from "../helpers/structureFixture";
import { heading, paragraph, prose } from "../unit/analysis/tone/segment/segmentFixture";

const RANT =
  "It is frankly laughable that anybody could have signed this off, and whoever did so should be ashamed of the mess they left behind them.";
const HEADINGS = ["Background", "Methodology", "Analysis", "Findings", "Opinion", "Discussion"];
const blocks = HEADINGS.flatMap((title, index) => [
  heading(`h${index}`, title),
  paragraph(`p${index}`, prose(150, `word${index}`)),
  ...(index === 2 ? [paragraph("odd", RANT)] : []),
]);
const document = makeStructureFixture(blocks);
const request = {
  toneReviewConsent: true,
  allowUnredacted: true,
  scope: "full",
  overlay: { profile: false },
};
const options = (provider: ToneReviewOptions["provider"], extra = {}): ToneReviewOptions => ({
  document,
  revision: "r1",
  provider,
  model: "maker-d/decider",
  stageTimeoutMs: 1_000,
  now: () => 0,
  ...extra,
});

/** Every label the same, so that only the paragraph questions can tell passages apart. */
const answers =
  ({ heated = 0.97, calm = 0.05, elsewhere = 0.02 } = {}): DecisionScript =>
  (name, question, { prompt }) => {
    if (question.type === "choice")
      return "cannot_tell" in question.criteria ? FIRST(question.criteria) : "analysis";
    if (prompt !== RANT) return name === "calm" ? 0.95 : name === "heated" ? elsewhere : 0.02;
    return name === "calm" ? calm : name === "heated" ? heated : 0.02;
  };
const FIRST = (criteria: Readonly<Record<string, string>>): string =>
  Object.keys(criteria)[0] ?? "";

describe("tone read by a decision model", () => {
  it("sends nothing without permission", async () => {
    const provider = decisionProvider(answers());
    await expect(
      runToneReview({ ...request, toneReviewConsent: false }, options(provider)),
    ).rejects.toBeInstanceOf(ToneConsentError);
    expect(provider.requests).toHaveLength(0);
  });

  it("reports the one heated paragraph, quoted exactly", async () => {
    const report = await runToneReview(request, options(decisionProvider(answers())));
    const found = report.issues.filter(
      ({ presentation }) => presentation?.headline === "This paragraph sounds heated.",
    );
    expect(found).toHaveLength(1);
    expect(RANT.startsWith(found[0]?.evidence[0]?.excerpt ?? "-")).toBe(true);
  });

  it.each([
    ["the answer is not near certain", { heated: 0.8 }],
    ["the second question does not bear it out", { calm: 0.6 }],
    ["the whole report is written that way", { elsewhere: 0.95 }],
  ])("says nothing when %s", async (_when, given) => {
    const report = await runToneReview(request, options(decisionProvider(answers(given))));
    expect(
      report.issues.filter(({ presentation }) => /heated/.test(presentation?.headline ?? "")),
    ).toEqual([]);
  });

  it("sends nothing again when nothing has changed", async () => {
    const provider = decisionProvider(answers());
    const cache = createToneModelCache();
    const first = await runToneReview(request, options(provider, { cache }));
    const sent = provider.requests.length;
    const again = await runToneReview(request, options(provider, { cache }));
    expect(provider.requests.length).toBe(sent);
    expect(again.issues.map(({ id }) => id)).toEqual(first.issues.map(({ id }) => id));
  });

  it("does not call a passage read when an answer is missing", async () => {
    const provider = decisionProvider((name, question, sent) =>
      sent.prompt === RANT ? undefined : answers()(name, question, sent),
    );
    const { coverage } = await runToneReview(request, options(provider));
    expect(coverage.complete).toBe(false);
  });
});
