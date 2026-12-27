import { afterEach, describe, expect, it, vi } from "vitest";
import {
  consumeTaskpaneTarget,
  setTaskpaneTarget,
  subscribeToTaskpaneTarget,
} from "../../../../src/shared/office/taskpaneNavigation";

describe("taskpane navigation", () => {
  afterEach(() => {
    consumeTaskpaneTarget();
  });

  it("keeps a request made before the pane is mounted, and gives it out once", () => {
    setTaskpaneTarget("semantic-review", "read-selection");
    expect(consumeTaskpaneTarget()).toEqual({
      target: "semantic-review",
      action: "read-selection",
    });
    expect(consumeTaskpaneTarget()).toBeNull();
  });

  it("keeps only the last request, because the pane opens on one page", () => {
    setTaskpaneTarget("profile");
    setTaskpaneTarget("review", "scan");
    expect(consumeTaskpaneTarget()).toEqual({ target: "review", action: "scan" });
  });

  it("hands a request straight to the mounted pane and keeps nothing for later", () => {
    const listener = vi.fn();
    const stop = subscribeToTaskpaneTarget(listener);
    setTaskpaneTarget("profile");
    expect(listener.mock.calls).toEqual([[{ target: "profile" }]]);
    expect(consumeTaskpaneTarget()).toBeNull();

    stop();
    setTaskpaneTarget("findings");
    expect(listener).toHaveBeenCalledOnce();
    expect(consumeTaskpaneTarget()).toEqual({ target: "findings" });
  });

  it("stores nothing and tells no other window, whose pane shows another document", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const channel = vi.fn();
    vi.stubGlobal("BroadcastChannel", channel);
    setTaskpaneTarget("profile");
    expect(setItem).not.toHaveBeenCalled();
    expect(channel).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
