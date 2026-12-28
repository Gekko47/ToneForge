/**
 * Fact or opinion, and one scale of certainty, as a decision model reads them (TN-12, TN-16).
 *
 * The answers are scripted: this shows which sentences are asked about and what is made of
 * the replies, and nothing about how well a real model judges.
 */
import { describe, expect, it } from "vitest";
import { createToneModelCache } from "../../src/analysis/tone/model/cache";
import { runToneReview, type ToneReviewOptions } from "../../src/analysis/tone/toneEngine";
import { decisionProvider, type DecisionScript } from "../helpers/decisionProvider";
import { makeStructureFixture } from "../helpers/structureFixture";
import { heading, paragraph } from "../unit/analysis/tone/segment/segmentFixture";

const BARE = "The people who laid the membrane had no training in such work.";
const RECORD = "The membrane was delivered to the site on 4 March 2021.";
const UNSURE = "Some evidence suggests that the leak began at the parapet joint.";
const SURE = "The leak began at the parapet joint and nowhere else on the roof.";
const FILLER =
  "I visited the building on two occasions and walked the whole of the roof with the site manager.";

const documentOf = (opinions = true) =>
  makeStructureFixture([
    heading("h1", "The roof"),
    paragraph("p1", FILLER),
    paragraph("p2", `${RECORD} ${BARE}`),
    paragraph("p3", FILLER),
    heading("h2", "The leak"),
    paragraph("p4", `${FILLER} ${UNSURE}`),
    paragraph("p5", FILLER),
    paragraph("p6", `${FILLER} ${SURE}`),
    heading("h3", "Opinion"),
    paragraph("p7", opinions ? `In my opinion the roof must be replaced. ${FILLER}` : FILLER),
    paragraph("p8", opinions ? `In my opinion the walls are sound. ${FILLER}` : FILLER),
  ]);
const request = {
  toneReviewConsent: true,
  allowUnredacted: true,
  scope: "full",
  overlay: { profile: false },
};
const run = (
  provider: ToneReviewOptions["provider"],
  extra: Partial<ToneReviewOptions> = {},
): ReturnType<typeof runToneReview> =>
  runToneReview(request, {
    document: documentOf(),
    revision: "r1",
    provider,
    model: "maker-d/decider",
    stageTimeoutMs: 1_000,
    now: () => 0,
    ...extra,
  });

const answers =
  ({ same = 0.9, surer = 0.9 } = {}): DecisionScript =>
  (name, question, { prompt }) => {
    if (question.type === "choice") {
      const labels = Object.keys(question.criteria);
      return labels.includes("analysis") ? "analysis" : (labels[0] ?? "");
    }
    if (name === "judges") return prompt === BARE ? 0.9 : 0.1;
    if (name === "same" || name === "surer") {
      if (!prompt.includes(UNSURE) || !prompt.includes(SURE)) return 0.1;
      return name === "same" ? same : surer;
    }
    return name === "calm" ? 0.95 : 0.02;
  };
const kind = (report: Awaited<ReturnType<typeof run>>, wanted: string) =>
  report.issues.filter(({ subcategory }) => subcategory === wanted);

describe("statements read by a decision model", () => {
  it("asks whether a bare judgement is a fact or an opinion, and leaves the record alone", async () => {
    const found = kind(await run(decisionProvider(answers())), "opinionAsFact");
    expect(found.map(({ evidence }) => evidence.map(({ excerpt }) => excerpt))).toEqual([[BARE]]);
    expect(found[0]?.presentation.headline).toBe("Is this a fact or your opinion?");
  });

  it("does not question a paragraph twice", async () => {
    const script = answers();
    const heated: DecisionScript = (name, question, request) =>
      name === "heated" && request.prompt.includes(BARE) ? 0.97 : script(name, question, request);
    const calm: DecisionScript = (name, question, request) =>
      name === "calm" && request.prompt.includes(BARE) ? 0.05 : heated(name, question, request);
    const report = await run(decisionProvider(calm));
    expect(kind(report, "heated")).toHaveLength(1);
    expect(kind(report, "opinionAsFact")).toEqual([]);
  });

  it("asks nothing of a report that never introduces an opinion", async () => {
    const provider = decisionProvider(answers());
    await run(provider, { document: documentOf(false) });
    expect(provider.requests.some(({ questions }) => questions?.["judges"])).toBe(false);
  });

  it("says nothing where most opinions stand bare", async () => {
    const script: DecisionScript = (name, question, sent) =>
      name === "judges" ? 0.9 : answers()(name, question, sent);
    expect(kind(await run(decisionProvider(script)), "opinionAsFact")).toEqual([]);
  });

  it("puts the two statements of one point side by side", async () => {
    const found = kind(await run(decisionProvider(answers())), "certaintySwap");
    expect(found.map(({ evidence }) => evidence.map(({ excerpt }) => excerpt))).toEqual([
      [UNSURE, SURE],
    ]);
  });

  it.each([
    ["they answer different questions", { same: 0.4 }],
    ["neither is clearly surer", { surer: 0.5 }],
  ])("says nothing when %s", async (_when, given) => {
    expect(kind(await run(decisionProvider(answers(given))), "certaintySwap")).toEqual([]);
  });

  it("does not weigh what a court decided against the author's own view", async () => {
    const provider = decisionProvider(answers());
    const document = makeStructureFixture([
      heading("h1", "The leak"),
      paragraph("p1", `${FILLER} ${UNSURE}`),
      paragraph("p2", `${FILLER} The court found that the leak began at the parapet joint.`),
    ]);
    await run(provider, { document });
    expect(provider.requests.some(({ questions }) => questions?.["surer"])).toBe(false);
  });

  it("sends nothing again when nothing has changed", async () => {
    const provider = decisionProvider(answers());
    const cache = createToneModelCache();
    await run(provider, { cache });
    const sent = provider.requests.length;
    await run(provider, { cache });
    expect(provider.requests).toHaveLength(sent);
  });

  it("says that a statement was not checked when no answer comes", async () => {
    const provider = decisionProvider((name, question, sent) =>
      name === "judges" ? undefined : answers()(name, question, sent),
    );
    const { coverage } = await run(provider);
    expect(coverage.complete).toBe(false);
    expect(coverage.limitations.map(({ code }) => code)).toContain("statements_not_read");
  });

  it("is not asked of an ordinary chat model", async () => {
    const { answersQuestions: _drop, ...chat } = decisionProvider(answers());
    const report = await run(chat);
    expect(chat.requests.some(({ questions }) => questions !== undefined)).toBe(false);
    expect(report.coverage.limitations.map(({ code }) => code)).not.toContain(
      "statements_not_read",
    );
  });
});
