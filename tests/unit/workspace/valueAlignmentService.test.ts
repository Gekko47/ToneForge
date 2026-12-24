import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyProposedValue,
  type ValueAlignmentProposal,
} from "../../../src/taskpane/workspace/services/valueAlignmentService";

const mocks = vi.hoisted(() => ({ snapshot: vi.fn(), apply: vi.fn() }));

vi.mock("../../../src/word/documentReader", () => ({ getStructuredSnapshot: mocks.snapshot }));
vi.mock("../../../src/reformat/valueAlignmentApply", () => ({ applyValueAlignment: mocks.apply }));

beforeEach(() => vi.resetAllMocks());

const proposal = {
  ok: true,
  quote: "Delay ran 12 weeks.",
  originalText: "12 weeks",
} as Extract<ValueAlignmentProposal, { ok: true }>;

describe("applying a proposed value", () => {
  it("writes while the sentence is still there", async () => {
    mocks.snapshot.mockResolvedValue({ analysisText: "Delay ran 12 weeks." });
    mocks.apply.mockResolvedValue({ verified: true, refusal: null });
    await expect(applyProposedValue(proposal)).resolves.toEqual({ applied: true, refusal: null });
  });

  it("refuses without writing when the sentence has changed since the preview", async () => {
    mocks.snapshot.mockResolvedValue({ analysisText: "Delay ran 13 weeks." });
    const outcome = await applyProposedValue(proposal);
    expect(outcome.applied).toBe(false);
    expect(mocks.apply).not.toHaveBeenCalled();
  });
});
