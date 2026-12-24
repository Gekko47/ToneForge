import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyAuthorReplacement,
  checkAuthorReplacement,
  PASSAGE_MOVED,
  readReplacementTarget,
} from "../../../src/taskpane/workspace/services/semanticService";
import type { ToneIssue } from "../../../src/analysis/tone/contracts/issue";

const mocks = vi.hoisted(() => ({ read: vi.fn(), apply: vi.fn() }));
vi.mock("../../../src/word/selectionScope", () => ({ readSelectionScope: () => mocks.read() }));
vi.mock("../../../src/reformat/semanticApply", () => ({
  applyApprovedSemanticRevision: (options: unknown) => mocks.apply(options),
}));

const TEXT = "The works took 12 weeks and were unquestionably late.";
const scope = (selectionHash: string, selectedText = TEXT) => ({
  status: "ok",
  scope: { anchor: { selectedText, selectionHash }, coversWholeParagraph: true },
});
const issue = {
  dimension: "T9",
  observed: { label: "x" },
  baseline: { label: "y" },
} as unknown as ToneIssue;

describe("semanticService", () => {
  beforeEach(() => {
    mocks.read.mockReset().mockResolvedValue(scope("h"));
    mocks.apply.mockReset().mockResolvedValue({ verified: true, refusal: null });
  });

  it("refuses a selection that is no longer the passage", async () => {
    mocks.read.mockResolvedValue(scope("h", "Something else."));
    await expect(readReplacementTarget(TEXT)).resolves.toEqual({
      status: "unavailable",
      reason: PASSAGE_MOVED,
    });
  });

  it("blocks a changed duration and only warns about a dropped qualifier", () => {
    const changed = checkAuthorReplacement({
      original: TEXT,
      replacement: TEXT.replace("12 weeks", "14 weeks"),
      issue,
    });
    expect(changed.blocked).toContain("14 weeks");
    const softened = checkAuthorReplacement({
      original: "The delay was not caused by rain.",
      replacement: "The delay was caused by rain.",
      issue,
    });
    expect(softened.blocked).toBeNull();
    expect(softened.warnings.length).toBeGreaterThan(0);
  });

  it("applies once, as the author, against the exact original", async () => {
    const target = await readReplacementTarget(TEXT);
    if (target.status !== "ok") throw new Error("no target");
    const replacement = TEXT.replace("unquestionably ", "");
    await expect(applyAuthorReplacement({ target: target.target, replacement })).resolves.toEqual({
      applied: true,
      refusal: null,
    });
    expect(mocks.apply).toHaveBeenCalledTimes(1);
    expect(mocks.apply.mock.calls[0]?.[0]).toMatchObject({
      revision: { original: TEXT, revised: replacement, source: "user", actionable: true },
    });
  });

  it("writes nothing when the selection moved, and passes a refusal through", async () => {
    const target = await readReplacementTarget(TEXT);
    if (target.status !== "ok") throw new Error("no target");
    mocks.read.mockResolvedValue(scope("other"));
    await expect(
      applyAuthorReplacement({ target: target.target, replacement: "New." }),
    ).resolves.toEqual({ applied: false, refusal: PASSAGE_MOVED });
    expect(mocks.apply).not.toHaveBeenCalled();
    mocks.read.mockResolvedValue(scope("h"));
    mocks.apply.mockResolvedValue({ verified: false, refusal: "Protected text." });
    await expect(
      applyAuthorReplacement({ target: target.target, replacement: "New." }),
    ).resolves.toEqual({ applied: false, refusal: "Protected text." });
  });
});
