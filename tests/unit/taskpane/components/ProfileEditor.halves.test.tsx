/**
 * The Style tab edits one half of a profile (ADR-0194).
 *
 * Runs against the real store: the fault to catch is a save that overwrites the
 * tone, which a mocked store cannot show.
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { updateDraft } from "../../../../src/core/domain/ProfileRecord";
import { withTone } from "../../../../src/core/domain/profileHalves";
import { createEmptyProfile, type StyleProfile } from "../../../../src/core/domain/StyleProfile";
import {
  createProfileRecord,
  loadProfileRecord,
  loadState,
  saveProfileRecord,
  setActiveProfile,
} from "../../../../src/core/state/persistence";
import { selectActiveProfile } from "../../../../src/core/state/profileSelectors";
import ProfileEditor from "../../../../src/taskpane/components/ProfileEditor";

const NOW = "2026-01-01T00:00:00.000Z";
const voice = (note: string): StyleProfile["semantic"] => ({
  ...createEmptyProfile("Voice").semantic,
  notes: [note],
});

function use(profile: StyleProfile): string {
  const { id } = createProfileRecord(profile.name, NOW, profile);
  setActiveProfile(id);
  return id;
}

async function rename(name: string): Promise<void> {
  const field = screen.getByLabelText(/profile name/i);
  await userEvent.clear(field);
  await userEvent.type(field, name);
  await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
}

describe("the Style tab and the tone half", () => {
  beforeEach(() => window.localStorage.clear());

  it("keeps a tone that was saved after this page opened", async () => {
    const id = use(createEmptyProfile("House"));
    render(<ProfileEditor />);
    const record = loadProfileRecord(id)!;
    saveProfileRecord(updateDraft(record, withTone(record.draft!, voice("Later")), NOW).record);

    await rename("House two");

    const draft = loadProfileRecord(id)!.draft!;
    expect(draft.name).toBe("House two");
    expect(draft.kind).toBe("combined");
    expect(draft.semantic.notes).toEqual(["Later"]);
  });

  it("says when a profile has no style, and saving one sets it and its protection", async () => {
    const tone = createEmptyProfile("Voice", 1, "semantic");
    const id = use({ ...tone, semantic: voice("Kept") });
    render(<ProfileEditor />);
    expect(screen.getByText(/this profile has no style yet/i)).toBeInTheDocument();
    expect(selectActiveProfile(loadState())).toBeNull();

    await rename("Voice and style");

    expect(screen.queryByText(/this profile has no style yet/i)).toBeNull();
    expect(selectActiveProfile(loadState())?.semantic.notes).toEqual(["Kept"]);
    expect(loadState().governanceProfiles[id]).toBeDefined();
    expect(Object.keys(loadState().profileRecords)).toEqual([id]);
  });

  it("opens on an empty profile, not on one that is not in use", () => {
    createProfileRecord("Voice", NOW, createEmptyProfile("Voice", 1, "semantic"));
    render(<ProfileEditor />);
    expect(screen.getByLabelText(/profile name/i)).toHaveValue("Untitled profile");
  });
});
