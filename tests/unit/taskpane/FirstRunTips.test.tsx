// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadState } from "../../../src/core/state/persistence";
import FirstRunTips, { FIRST_RUN_TIP } from "../../../src/taskpane/components/FirstRunTips";
import { __resetPersistedStore } from "../../../src/taskpane/state/usePersistedState";

describe("first-run tips", () => {
  beforeEach(() => {
    window.localStorage.clear();
    __resetPersistedStore();
  });
  afterEach(cleanup);

  it("shows until dismissed, and stays dismissed", async () => {
    render(<FirstRunTips />);
    expect(screen.getByText(FIRST_RUN_TIP)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Got it" }));

    expect(screen.queryByRole("region", { name: "Getting started" })).toBeNull();
    expect(loadState().settings.firstRunTipsDismissed).toBe(true);
  });
});
