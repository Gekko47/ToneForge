import { describe, expect, it, vi } from "vitest";
import {
  runToneReview,
  ToneConsentError,
  type ToneReviewOptions,
} from "../../../../src/analysis/tone/toneEngine";
import { buildProfilePrompt } from "../../../../src/analysis/tone/model/prompts";
import { coordinateRecheck } from "../../../../src/taskpane/workspace/recheck/recheckCoordinator";
import { makeStructureFixture } from "../../../helpers/structureFixture";
import { scripted } from "./model/scripted";
import { heading, paragraph, prose } from "./segment/segmentFixture";

const fixture = makeStructureFixture(
  ["Background", "Analysis", "Findings"].flatMap((title, index) => [
    heading(`h${index}`, title),
    paragraph(`p${index}`, prose(250, `w${index}`)),
  ]),
);

function options(provider: ToneReviewOptions["provider"]): ToneReviewOptions {
  return { document: fixture, revision: "r1", provider, model: "m", stageTimeoutMs: 1_000 };
}

describe("tone privacy gates", () => {
  it.each([
    [false, true],
    [true, false],
    [false, false],
  ])("sends nothing with consent %s and Send %s", async (toneReviewConsent, allowUnredacted) => {
    const provider = scripted(() => "{}");

    await expect(
      runToneReview(
        { toneReviewConsent, allowUnredacted, scope: "full", overlay: { profile: false } },
        options(provider),
      ),
    ).rejects.toThrow(ToneConsentError);
    expect(provider.requests).toHaveLength(0);
  });

  it("refuses to build a prompt without the raw-text opt-in", () => {
    const build = vi.fn(() =>
      buildProfilePrompt({ includeRawText: false } as Parameters<typeof buildProfilePrompt>[0]),
    );
    expect(build).toThrow(/explicit consent/);
  });

  const grant = { documentId: "d", provider: "openrouter", model: "m" };

  it.each([
    ["no grant yet, or re-checks stopped", null, grant, true],
    ["consent withdrawn", grant, grant, false],
    ["provider changed", grant, { ...grant, provider: "ollama" }, true],
    ["model changed", grant, { ...grant, model: "other" }, true],
    ["another document", grant, { ...grant, documentId: "e" }, true],
  ])("asks for Send again: %s", async (_label, held, request, consentGranted) => {
    const run = vi.fn(async () => "ran");

    const outcome = await coordinateRecheck({ grant: held, request, consentGranted, run });

    expect(outcome.status).toBe("needs-send");
    expect(run).not.toHaveBeenCalled();
  });
});
