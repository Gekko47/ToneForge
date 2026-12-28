/** The rules chosen for the requirements checklist are kept, and a bad value costs nothing else. */
import { describe, expect, it } from "vitest";
import { migrate } from "../../../../src/core/state/migration";
import { loadState, saveState } from "../../../../src/core/state/persistence";

describe("the chosen report rules", () => {
  it("starts with none chosen, and keeps a choice", () => {
    expect(loadState().settings.reportRules).toBeUndefined();
    const state = loadState();
    saveState({ ...state, settings: { ...state.settings, reportRules: ["iba"] } });
    expect(loadState().settings.reportRules).toEqual(["iba"]);
  });

  it.each([
    ["one it does not know", ["pd35", "old-rules"], ["pd35"]],
    ["something that is not a list", "pd35", undefined],
  ])("reads %s without losing the other settings", (_name, stored, expected) => {
    const state = loadState();
    const { settings } = migrate({
      ...state,
      settings: { ...state.settings, autoScan: false, reportRules: stored },
    });
    expect(settings.reportRules).toEqual(expected);
    expect(settings.autoScan).toBe(false);
  });
});
