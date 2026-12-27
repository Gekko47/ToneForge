/** The offer to take back a group: when it is made, and how it is checked. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyWithTakeBack,
  TAKE_BACK_LATE,
  TAKE_BACK_UNSURE,
} from "../../../src/reformat/takeBack";

const mocks = vi.hoisted(() => ({ list: vi.fn(), reject: vi.fn(), snapshot: vi.fn() }));
vi.mock("../../../src/word/takeBack", async (original) => ({
  ...(await original<object>()),
  readTrackedList: mocks.list,
  rejectWritten: mocks.reject,
}));
vi.mock("../../../src/word/documentReader", () => ({ getStructuredSnapshot: mocks.snapshot }));

const written = () => Promise.resolve({ verified: true });

beforeEach(() => {
  mocks.list.mockResolvedValueOnce(["old"]).mockResolvedValueOnce(["old", "new", "gone"]);
  mocks.reject.mockResolvedValue(true);
  mocks.snapshot.mockResolvedValue({ contentHash: "before" });
});

describe("taking back a group", () => {
  it("rejects what the write added, then checks that the text is as it was", async () => {
    const { takeBack } = await applyWithTakeBack("before", written);
    expect(await takeBack?.()).toEqual({ verified: true, refusal: null });
    expect(mocks.reject).toHaveBeenCalledWith(["old", "new", "gone"], [1, 2]);
  });

  it("says so when the document has moved on, and when the text does not match", async () => {
    const { takeBack } = await applyWithTakeBack("before", written);
    mocks.snapshot.mockResolvedValue({ contentHash: "another" });
    expect((await takeBack?.())?.refusal).toBe(TAKE_BACK_UNSURE);
    mocks.reject.mockResolvedValue(false);
    expect((await takeBack?.())?.refusal).toBe(TAKE_BACK_LATE);
  });

  it("is not offered for a change that was not verified", async () => {
    const { outcome, takeBack } = await applyWithTakeBack("before", () =>
      Promise.resolve({ verified: false }),
    );
    expect(outcome.verified).toBe(false);
    expect(takeBack).toBeNull();
  });

  it("does not stop the change when the list cannot be read", async () => {
    mocks.list.mockReset().mockRejectedValue(new Error("Word is busy"));
    const { outcome, takeBack } = await applyWithTakeBack("before", written);
    expect(outcome.verified).toBe(true);
    expect(takeBack).toBeNull();
  });
});
