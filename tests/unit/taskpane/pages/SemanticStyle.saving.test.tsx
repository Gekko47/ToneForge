/**
 * What the tone profile page does to the store.
 *
 * Runs against the real persistence layer: the page once announced a publish it
 * had never saved, which a mocked store cannot show.
 */
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadState } from "../../../../src/core/state/persistence";
import type { ProfileRecord } from "../../../../src/core/domain/ProfileRecord";
import { AnnouncementProvider } from "../../../../src/taskpane/shell/announcementContext";
import SemanticStyle from "../../../../src/taskpane/pages/SemanticStyle";

vi.mock("../../../../src/commands/ribbonState", () => ({ syncSemanticRibbon: vi.fn() }));

function renderPage() {
  return render(
    <AnnouncementProvider>
      <SemanticStyle onBack={() => undefined} onOpenSettings={() => undefined} />
    </AnnouncementProvider>,
  );
}

function stored(): ProfileRecord {
  const state = loadState();
  const id = state.activeSemanticProfileId;
  if (id === null) throw new Error("no active semantic profile");
  return state.semanticProfileRecords[id]!;
}

/** The first match: one revision number can have two entries in the history. */
const press = (name: string | RegExp) =>
  userEvent.click(screen.getAllByRole("button", { name })[0]!);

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
    await press("Create empty profile");
    await press("Publish draft");

    expect(stored().published).toHaveLength(1);
    expect(stored().activePublishedRevision).toBe(1);

    page.unmount();
    renderPage();
    expect(screen.getByTestId("record-summary")).toHaveTextContent("Published versions: 1");
  });

  it("stores activate, restore, recall and discard", async () => {
    renderPage();
    await press("Create empty profile");
    await press("Publish draft");
    await setNotes("Second");
    await press("Publish draft");
    expect(stored().activePublishedRevision).toBe(2);

    await press("Activate published revision 1");
    expect(stored().activePublishedRevision).toBe(1);

    await press("Restore published revision 2 as a draft");
    expect(stored().draft?.semantic.notes).toEqual(["Second"]);

    await press(/^Show all revisions/);
    await press("Recall revision 1 as a new draft");
    expect(stored().draft?.semantic.notes).toEqual([]);

    await press("Discard draft");
    expect(stored().draft).toBeNull();
  });

  it("keeps earlier draft edits when editing after a publish", async () => {
    renderPage();
    await press("Create empty profile");
    await press("Publish draft");
    await setNotes("Kept");
    await press(/^Technicality/);
    await userEvent.click(screen.getByLabelText("Explains technical terms"));

    expect(stored().draft?.semantic.notes).toEqual(["Kept"]);
    expect(screen.getByLabelText("Notes")).toHaveValue("Kept");
  });

  it("records one revision for the edits of one visit, and a new one for the next", async () => {
    const page = renderPage();
    await press("Create empty profile");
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
    await press("Create empty profile");
    await setNotes("Published");
    await press("Publish draft");
    await setNotes("Later");

    expect(stored().activePublishedRevision).toBe(2);
    expect(stored().draft?.revision).toBe(3);
  });

  it("leaves the history reachable after discarding a draft never published", async () => {
    renderPage();
    await press("Create empty profile");
    await press("Discard draft");
    await press(/^Show all revisions/);
    await press("Recall revision 1 as a new draft");

    expect(stored().draft).not.toBeNull();
  });

  it("gives each empty profile its own name", async () => {
    renderPage();
    await press("Create empty profile");
    await press("Create empty profile");

    const names = Object.values(loadState().semanticProfileRecords).map((entry) => entry.name);
    expect(names).toEqual(["New semantic style", "New semantic style 2"]);
  });
});
