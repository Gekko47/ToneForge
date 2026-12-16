import { afterEach, describe, expect, it } from "vitest";
import { getCachedHostInfo, setCachedHostInfo } from "../../../../src/shared/office/hostInfo";

describe("cached host info", () => {
  afterEach(() => {
    setCachedHostInfo(null);
  });

  it("returns null before anything is cached", () => {
    expect(getCachedHostInfo()).toBeNull();
  });

  it("stores and reads back the Office onReady identity", () => {
    setCachedHostInfo({ host: "Word", platform: "Mac" });
    expect(getCachedHostInfo()).toEqual({ host: "Word", platform: "Mac" });
  });

  it("clears the cached identity when set to null", () => {
    setCachedHostInfo({ host: "Word", platform: "PC" });
    setCachedHostInfo(null);
    expect(getCachedHostInfo()).toBeNull();
  });
});
