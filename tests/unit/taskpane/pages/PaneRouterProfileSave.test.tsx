/** Saving or switching the style profile keeps the user on the profile page. */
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
  isTrackedEditingEnabled: () => false,
}));

import PaneRouter from "../../../../src/taskpane/shell/PaneRouter";

const LAZY_PAGE = { timeout: 5000 } as const;

function seed(name: string): string {
  const profile = createEmptyProfile(name);
  saveProfileRecord(createRecord(profile.id, name, "2026-01-01T00:00:00.000Z", profile));
  return profile.id;
}

describe("the style profile page", () => {
  beforeEach(() => {
    window.localStorage.clear();
    __resetPersistedStore();
  });

  it("stays open after the first save, shows it and says it once", async () => {
    render(<PaneRouter initialPage="profile" />);
    const name = await screen.findByLabelText(/Profile name/, {}, LAZY_PAGE);
    await userEvent.clear(name);
    await userEvent.type(name, "House");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));

    expect(loadState().activeProfileId).not.toBeNull();
    expect(await screen.findByTestId("profile-editor-success")).toHaveTextContent("Profile saved.");
    expect(screen.getByLabelText(/Profile name/)).toHaveValue("House");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Profile saved."));
  });

  it("stays open when another saved profile is chosen", async () => {
    setActiveProfile(seed("First"));
    seed("Second");
    render(<PaneRouter initialPage="profile" />);
    await userEvent.click(
      await screen.findByRole("combobox", { name: /Saved profiles/ }, LAZY_PAGE),
    );
    await userEvent.click(await screen.findByRole("option", { name: /^Second/ }));

    await waitFor(() => expect(screen.getByLabelText(/Profile name/)).toHaveValue("Second"));

    // The revision panel moves with it, so Publish cannot reach the other profile.
    await userEvent.click(screen.getByRole("button", { name: "Publish draft" }));
    const published = Object.values(loadState().profileRecords)
      .filter((record) => record.published.length > 0)
      .map((record) => record.name);
    expect(published).toEqual(["Second"]);
  });
});
