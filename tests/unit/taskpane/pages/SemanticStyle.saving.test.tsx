/**
 * What the tone profile page does to the store.
 *
 * Runs against the real persistence layer: the page once announced a publish it
 * had never saved, which a mocked store cannot show.
 */
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import {
  createProfileRecord,
  loadState,
  saveProfileRecord,
  setActiveProfile,
  updateGovernancePolicy,
} from "../../../../src/core/state/persistence";
import { selectActiveProfile } from "../../../../src/core/state/profileSelectors";
import { createEmptyProfile } from "../../../../src/core/domain/StyleProfile";
import { publishDraft, type ProfileRecord } from "../../../../src/core/domain/ProfileRecord";
import { AnnouncementProvider } from "../../../../src/taskpane/shell/announcementContext";
import SemanticStyle from "../../../../src/taskpane/pages/SemanticStyle";

const NOW = "2026-01-01T00:00:00.000Z";

function renderPage() {
  return render(
    <AnnouncementProvider>
      <SemanticStyle onOpenSettings={() => undefined} />
    </AnnouncementProvider>,
  );
}

function stored(): ProfileRecord {
  const state = loadState();
  const id = state.activeProfileId;
  if (id === null) throw new Error("no active profile");
  return state.profileRecords[id]!;
}

/** The first match: one revision number can have two entries in the history. */
const press = async (name: string | RegExp) =>
  // Waits, because a dialog's buttons arrive after its opening animation.
  userEvent.click((await screen.findAllByRole("button", { name }))[0]!);

/** Type a note and leave the field, which saves it. */
async function setNotes(text: string): Promise<void> {
  if (screen.queryByLabelText("Notes") === null) {
    await press(/^Lexical preferences and notes/);
  }
  const notes = screen.getByLabelText("Notes");
  await userEvent.clear(notes);
  await userEvent.type(notes, text);
  await act(async () => notes.blur());
}

describe("saving a tone profile", () => {
  beforeEach(() => window.localStorage.clear());

  it("stores a publish, and still shows it after the page is reopened", async () => {
    const page = renderPage();
    await press("Start blank");
    await press("Publish draft");

    expect(stored().published).toHaveLength(1);
    expect(stored().activePublishedRevision).toBe(1);

    page.unmount();
    renderPage();
    expect(screen.getByTestId("record-summary")).toHaveTextContent("In use: version 1.");
  });

  it("stores activate, restore, recall and discard", async () => {
    renderPage();
    await press("Start blank");
    await press("Publish draft");
    await setNotes("Second");
    await press("Publish draft");
    expect(stored().activePublishedRevision).toBe(2);

    await press("Activate published revision 1");
    expect(stored().activePublishedRevision).toBe(1);

    await press("Restore published revision 2 as a draft");
    expect(stored().draft?.semantic.notes).toEqual(["Second"]);

    await press(/^Show every change/);
    await press("Recall revision 1 as a new draft");
    expect(stored().draft?.semantic.notes).toEqual([]);

    await press("Discard draft");
    expect(stored().draft).toBeNull();
  });

  it("keeps earlier draft edits when editing after a publish", async () => {
    renderPage();
    await press("Start blank");
    await press("Publish draft");
    await setNotes("Kept");
    await press(/^Technicality/);
    await userEvent.click(screen.getByLabelText("Explains technical terms"));

    expect(stored().draft?.semantic.notes).toEqual(["Kept"]);
    expect(screen.getByLabelText("Notes")).toHaveValue("Kept");
  });

  it("records one revision for the edits of one visit, and a new one for the next", async () => {
    const page = renderPage();
    await press("Start blank");
    await setNotes("One");
    await setNotes("Two");
    await setNotes("Three");
    expect(stored().revisions.map((entry) => entry.revision)).toEqual([1, 2]);
    expect(stored().draft?.semantic.notes).toEqual(["Three"]);

    page.unmount();
    renderPage();
    await setNotes("Four");
    expect(stored().revisions.map((entry) => entry.revision)).toEqual([1, 2, 3]);
  });

  it("does not fold an edit into a revision that was published", async () => {
    renderPage();
    await press("Start blank");
    await setNotes("Published");
    await press("Publish draft");
    await setNotes("Later");

    expect(stored().activePublishedRevision).toBe(2);
    expect(stored().draft?.revision).toBe(3);
  });

  it("leaves the history reachable after discarding a draft never published", async () => {
    renderPage();
    await press("Start blank");
    await press("Discard draft");
    await press(/^Show every change/);
    await press("Recall revision 1 as a new draft");

    expect(stored().draft).not.toBeNull();
  });

  it("gives each empty profile its own name", async () => {
    renderPage();
    await press("Start blank");
    await press("New profile, blank tone");

    const names = Object.values(loadState().profileRecords).map((entry) => entry.name);
    expect(names).toEqual(["New profile", "New profile 2"]);
  });

  it("says which profile is in use after one is deleted, and keeps focus", async () => {
    const { container } = renderPage();
    const line = () => container.querySelector('[data-page="semantic-style"] > p')?.textContent;
    await press("Start blank");
    await press("New profile, blank tone");
    await press("Use New profile");
    expect(line()).toBe("New profile is now in use.");

    await press("Delete New profile 2");
    await press("Delete profile");
    expect(line()).toBe("Profile deleted. New profile is in use.");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "New profile, blank tone" })).toHaveFocus(),
    );
  });

  describe("in a profile that already has a style", () => {
    /** A published style, in use, with its own protection. */
    function useHouseStyle(): string {
      const seed = createEmptyProfile("House");
      seed.typography = { ...seed.typography, emDash: "hyphen" };
      const record = createProfileRecord("House", NOW, seed);
      saveProfileRecord(publishDraft(record, NOW).record);
      setActiveProfile(record.id);
      const policy = loadState().governanceProfiles[record.id]!;
      updateGovernancePolicy(record.id, {
        ...policy,
        protection: { ...policy.protection, protectFields: true },
      });
      return record.id;
    }

    it("adds the tone to that profile, and reviews wait for the publish", async () => {
      const id = useHouseStyle();
      renderPage();
      expect(screen.getByText(/this profile has no tone yet/i)).toBeInTheDocument();
      await press("Start blank");
      await setNotes("Measured");

      expect(Object.keys(loadState().profileRecords)).toEqual([id]);
      expect(stored().draft?.typography.emDash).toBe("hyphen");
      expect(selectActiveProfile(loadState(), "semantic")).toBeNull();

      await press("Publish draft");
      const inUse = selectActiveProfile(loadState(), "semantic");
      expect(inUse?.semantic.notes).toEqual(["Measured"]);
      expect(selectActiveProfile(loadState())).toEqual(inUse);
    });

    it("makes a second voice with the same style and protection", async () => {
      const id = useHouseStyle();
      renderPage();
      await press("Start blank");
      await setNotes("First voice");
      await press("New profile, blank tone");

      expect(stored().id).not.toBe(id);
      expect(stored().draft?.typography.emDash).toBe("hyphen");
      expect(stored().draft?.semantic.notes).toEqual([]);
      expect(loadState().governanceProfiles[stored().id]?.protection.protectFields).toBe(true);
      expect(loadState().profileRecords[id]?.draft?.semantic.notes).toEqual(["First voice"]);
    });
  });
});
