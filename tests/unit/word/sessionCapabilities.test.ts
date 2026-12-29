import { beforeEach, describe, expect, it, vi } from "vitest";

const probe = vi.hoisted(() => vi.fn());
vi.mock("../../../src/word/capabilityProbe", () => ({ probeWordCapabilities: probe }));

const FULL = {
  supportsStyleRead: true,
  supportsParagraphFormatRead: true,
  supportsTables: true,
  supportsSections: true,
  supportsHeadersFooters: true,
};

describe("sessionCapabilities", () => {
  let sessionCapabilities: () => Promise<unknown>;

  beforeEach(async () => {
    vi.resetModules();
    ({ sessionCapabilities } = await import("../../../src/word/sessionCapabilities"));
  });

  it("asks Word once, for callers at the same time and later", async () => {
    probe.mockResolvedValue(FULL);
    await Promise.all([sessionCapabilities(), sessionCapabilities()]);
    await sessionCapabilities();
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it.each(Object.keys(FULL))("asks again when %s was not confirmed", async (name) => {
    probe.mockResolvedValueOnce({ ...FULL, [name]: false }).mockResolvedValue(FULL);
    await sessionCapabilities();
    await expect(sessionCapabilities()).resolves.toEqual(FULL);
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it("asks again after a failure", async () => {
    probe.mockRejectedValueOnce(new Error("busy")).mockResolvedValue(FULL);
    await expect(sessionCapabilities()).rejects.toThrow("busy");
    await expect(sessionCapabilities()).resolves.toEqual(FULL);
  });
});
