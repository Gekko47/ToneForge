/** Starting or switching a profile keeps the user on the Profile page. */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createRecord } from "../../../../src/core/domain/ProfileRecord";
import { createEmptyProfile } from "../../../../src/core/domain/StyleProfile";
import { loadState, saveProfileRecord, setActiveProfile } from "../../../../src/core/state";
import { __resetPersistedStore } from "../../../../src/taskpane/state/usePersistedState";

vi.mock("../../../../src/word/documentObserver", () => ({
  createDocumentObserver: () => ({
    startObserver: vi.fn(),
    stopObserver: vi.fn(),
    onDocumentChanged: vi.fn(),
    setReviewSuspended: vi.fn(),
  }),
}));
vi.mock("../../../../src/reformat", () => ({
  prepareReformatHost: vi.fn(async () => null),
  sessionCapabilities: vi.fn(async () => null),
  isTrackedEditingEnabled: () => false,
}));

import PaneRouter from "../../../../src/taskpane/shell/PaneRouter";

const LAZY_PAGE = { timeout: 5000 } as const;

function seed(name: string): string {
  const profile = createEmptyProfile(name);
  saveProfileRecord(createRecord(profile.id, name, "2026-01-01T00:00:00.000Z", profile));
  return profile.id;
}

describe("the Profile page in the pane", () => {
  beforeEach(() => {
    window.localStorage.clear();
    __resetPersistedStore();
  });

  it("goes from no profile to a working one in a press, and says so", async () => {
    render(<PaneRouter initialPage="profile" />);
    await userEvent.click(
      await screen.findByRole("button", { name: "UK expert report" }, LAZY_PAGE),
    );

    expect(await screen.findByRole("combobox", { name: "Profile in use" })).toHaveTextContent(
      "UK expert report",
    );
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("UK expert report is in use."),
    );
    // The button that was pressed has gone, so focus is put on what replaced it.
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it("stays open when another profile is chosen, and changes that one only", async () => {
    setActiveProfile(seed("First"));
    seed("Second");
    render(<PaneRouter initialPage="profile" />);
    const picker = await screen.findByRole("combobox", { name: "Profile in use" }, LAZY_PAGE);
    await userEvent.click(picker);
    await userEvent.click(await screen.findByRole("option", { name: "Second" }));
    await waitFor(() => expect(picker).toHaveTextContent("Second"));

    await userEvent.click(screen.getByRole("button", { name: /^Spelling/ }));
    await userEvent.click(screen.getByLabelText("English"));
    await userEvent.click(await screen.findByRole("option", { name: "British" }));
    await userEvent.click(screen.getByRole("button", { name: "Use now" }));
    const published = Object.values(loadState().profileRecords)
      .filter((record) => record.published.length > 0)
      .map((record) => record.name);
    expect(published).toEqual(["Second"]);
  });
});
