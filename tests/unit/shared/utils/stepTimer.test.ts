import { afterEach, describe, expect, it, vi } from "vitest";
import { logger } from "../../../../src/shared/utils/logger";
import { markStep, noteChange, timed } from "../../../../src/shared/utils/stepTimer";

afterEach(() => vi.restoreAllMocks());

describe("step timing", () => {
  it("records the duration and the time since the last change", async () => {
    const debug = vi.spyOn(logger, "debug").mockImplementation(() => undefined);
    const clock = vi.spyOn(performance, "now");

    clock.mockReturnValue(100);
    noteChange();
    clock.mockReturnValueOnce(1300).mockReturnValue(1550);
    await expect(timed("7 full read", async () => "done")).resolves.toBe("done");

    expect(debug).toHaveBeenCalledWith("[timing] 7 full read", { ms: 250, sinceChangeMs: 1450 });
  });

  it("records a step that fails, and passes the failure on", async () => {
    const debug = vi.spyOn(logger, "debug").mockImplementation(() => undefined);

    await expect(timed("3 text check", () => Promise.reject(new Error("no")))).rejects.toThrow(
      "no",
    );

    expect(debug).toHaveBeenCalledWith("[timing] 3 text check", expect.any(Object));
  });

  it("records counts given with a mark", () => {
    const debug = vi.spyOn(logger, "debug").mockImplementation(() => undefined);

    markStep("9 findings shown", { findings: 3 });

    expect(debug.mock.calls[0]?.[1]).toMatchObject({ findings: 3 });
  });
});
