import { describe, expect, it } from "vitest";
import type { LlmRequest } from "../../src/ai/providers/LlmProvider";
import { createToneModelCache } from "../../src/analysis/tone/model/cache";
import {
  runToneReview,
  ToneConsentError,
  ToneStaleError,
  type ToneReviewOptions,
} from "../../src/analysis/tone/toneEngine";
import { isSafeWording } from "../../src/analysis/tone/presentation/validate";
import { heading, paragraph, prose } from "../unit/analysis/tone/segment/segmentFixture";
import { answerFor, scripted, sent } from "../unit/analysis/tone/model/scripted";
import { makeStructureFixture } from "../helpers/structureFixture";

const HEADINGS = ["Background", "Methodology", "Analysis", "Findings", "Opinion", "Discussion"];
const ODD = "The delay was unquestionably caused by the contractor alone.";

const blocks = HEADINGS.flatMap((title, index) => [
  heading(`h${index}`, title),
  paragraph(`p${index}`, index === 4 ? `${ODD} ${prose(150, "odd")}` : prose(150, `word${index}`)),
]);
const fixture = makeStructureFixture(blocks);

const request = {
  toneReviewConsent: true,
  allowUnredacted: true,
  scope: "full",
  overlay: { profile: false },
};

function model(verdict = "confirmed", wording: Record<string, unknown> = {}) {
  return scripted((call: LlmRequest) => {
    if (call.systemPrompt?.startsWith("You check") === true) {
      return JSON.stringify({ results: [{ id: "c1", verdict, reason: "stated why", ...wording }] });
    }
    return answerFor(sent(call), (segment) => ({
      T5: segment.text.startsWith(ODD)
        ? { strength: "categorical", c: "high", q: [ODD] }
        : { strength: "qualified", c: "high", q: [segment.text.slice(0, 40)] },
    }));
  });
}

function options(
  provider: ToneReviewOptions["provider"],
  extra: Partial<ToneReviewOptions> = {},
): ToneReviewOptions {
  return {
    document: fixture,
    revision: "r1",
    provider,
    model: "m",
    stageTimeoutMs: 1_000,
    now: () => 0,
    ...extra,
  };
}

const t5 = (report: Awaited<ReturnType<typeof runToneReview>>) =>
  report.issues.filter((issue) => issue.dimension === "T5");

describe("runToneReview", () => {
  it("throws before any provider call without both consent gates", async () => {
    const provider = model();
    await expect(
      runToneReview({ ...request, toneReviewConsent: false }, options(provider)),
    ).rejects.toBeInstanceOf(ToneConsentError);
    await expect(
      runToneReview({ ...request, allowUnredacted: undefined }, options(provider)),
    ).rejects.toBeInstanceOf(ToneConsentError);
    expect(provider.requests).toHaveLength(0);
  });

  it("finds the departure with exact evidence and a confirmed severity", async () => {
    const stages: string[] = [];
    const report = await runToneReview(
      request,
      options(model(), { onProgress: (progress) => stages.push(progress.stage) }),
    );
    expect(t5(report)).toHaveLength(1);
    const [issue] = t5(report);
    expect(issue).toMatchObject({
      severity: "high",
      comparedWith: "document",
      classification: "internal_departure",
      adjudication: { status: "confirmed", reason: "stated why" },
    });
    const span = issue!.evidence[0]!;
    expect(fixture.fullText.slice(span.documentStart, span.documentEnd)).toBe(ODD);
    expect(issue!.comparisonEvidence.length).toBeGreaterThan(0);
    expect(isSafeWording(issue!.presentation.headline, 120)).toBe(true);
    expect(report.coverage.complete).toBe(true);
    expect(report.coverage.segmentsProfiled).toBe(6);
    expect(Object.keys(report.timingsMs)).toEqual([
      "structure",
      "profile",
      "compare",
      "adjudicate",
    ]);
    expect(new Set(stages)).toEqual(new Set(["structure", "profile"]));
  });

  it("removes a dismissed difference and lowers a downgraded one", async () => {
    const dismissed = await runToneReview(request, options(model("dismiss")));
    expect(t5(dismissed)).toEqual([]);
    expect(dismissed.coverage.adjudicationsDismissed).toBe(1);
    const downgraded = await runToneReview(request, options(model("downgrade")));
    expect(t5(downgraded)[0]?.severity).toBe("medium");
  });

  it("uses safe model wording and falls back otherwise", async () => {
    const good = await runToneReview(
      request,
      options(model("confirmed", { headline: "This opinion is stated with less reservation." })),
    );
    expect(t5(good)[0]?.presentation.source).toBe("model");
    const bad = await runToneReview(
      request,
      options(model("confirmed", { headline: 'Replace it with "may have".' })),
    );
    expect(t5(bad)[0]?.presentation.source).toBe("template");
  });

  it("is deterministic and re-checks from the cache and earlier verdicts", async () => {
    const cache = createToneModelCache(() => 0);
    const provider = model();
    const first = await runToneReview(request, options(provider, { cache }));
    const calls = provider.requests.length;
    const again = await runToneReview(
      request,
      options(provider, {
        cache,
        reuse: { previousReport: first, changedSegmentIds: new Set() },
      }),
    );
    expect(provider.requests).toHaveLength(calls);
    expect(again.issues).toEqual(first.issues);
  });

  it("aborts on a stale document and reports a cancelled run as partial", async () => {
    let revision = "r1";
    const stale = scripted((call) => {
      revision = "r2";
      return answerFor(sent(call), () => ({}));
    });
    await expect(
      runToneReview(request, options(stale, { currentRevision: () => revision })),
    ).rejects.toBeInstanceOf(ToneStaleError);
    const controller = new AbortController();
    const cancelling = scripted((call) => {
      controller.abort();
      return answerFor(sent(call), () => ({}));
    });
    const partial = await runToneReview(
      request,
      options(cancelling, { signal: controller.signal }),
    );
    expect(partial.coverage.complete).toBe(false);
    expect(partial.coverage.limitations).toContainEqual({ code: "cancelled", count: 1 });
  });

  it("counts the passages where a measurement was kept over the model's answer", async () => {
    const disagree = scripted((call: LlmRequest) =>
      answerFor(sent(call), () => ({ T8: { modality: "frequent", c: "high", q: [] } })),
    );
    const report = await runToneReview(request, options(disagree));
    expect(report.coverage.limitations).toContainEqual({
      code: "measurement_kept",
      count: report.coverage.segmentsProfiled,
    });
  });
});
