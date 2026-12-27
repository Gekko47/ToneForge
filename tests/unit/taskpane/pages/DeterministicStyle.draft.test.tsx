/** The style editor shows the newest draft and follows it (ADR-0180). */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { createRecord, publishDraft, updateDraft } from "../../../../src/core/domain/ProfileRecord";
import { createEmptyProfile } from "../../../../src/core/domain/StyleProfile";
import { loadProfileRecord, saveProfileRecord, setActiveProfile } from "../../../../src/core/state";
import DeterministicStyle from "../../../../src/taskpane/pages/DeterministicStyle";
import { AnnouncementProvider } from "../../../../src/taskpane/shell/announcementContext";
import { __resetPersistedStore } from "../../../../src/taskpane/state/usePersistedState";

const NOW = "2026-01-01T00:00:00.000Z";

/** Revision 1 published as "Published", revision 2 a newer draft banning "very". */
function seed(): string {
  const profile = createEmptyProfile("Published");
  const published = publishDraft(createRecord(profile.id, "Published", NOW, profile), NOW).record;
  const draft = {
    ...profile,
    name: "Newer draft",
    language: { ...profile.language, bannedTerms: ["very"] },
  };
  saveProfileRecord(updateDraft(published, draft, NOW).record);
  setActiveProfile(profile.id);
  return profile.id;
}

const show = () =>
  render(
    <AnnouncementProvider>
      <DeterministicStyle />
    </AnnouncementProvider>,
  );
const nameBox = () => screen.getByLabelText(/Profile name/);

describe("the style editor and a newer draft", () => {
  beforeEach(() => {
    window.localStorage.clear();
    __resetPersistedStore();
  });

  it("opens the draft, so a save keeps what it holds", async () => {
    const id = seed();
    show();
    expect(nameBox()).toHaveValue("Newer draft");

    await userEvent.type(nameBox(), " 2");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));

    const { draft } = loadProfileRecord(id)!;
    expect(draft?.name).toBe("Newer draft 2");
    expect(draft?.language.bannedTerms).toEqual(["very"]);
    expect(screen.getByTestId("profile-editor-success")).toHaveTextContent("Profile saved.");
  });

  it("shows the published version once the draft is discarded", async () => {
    seed();
    show();
    await userEvent.click(screen.getByRole("button", { name: "Discard draft" }));
    await waitFor(() => expect(nameBox()).toHaveValue("Published"));
  });

  it("never replaces edits that are not saved", async () => {
    seed();
    show();
    await userEvent.type(nameBox(), " edited");
    await userEvent.click(screen.getByRole("button", { name: "Discard draft" }));
    await waitFor(() =>
      expect(screen.getByTestId("record-summary")).toHaveTextContent("No unused changes."),
    );
    expect(nameBox()).toHaveValue("Newer draft edited");
  });
});
