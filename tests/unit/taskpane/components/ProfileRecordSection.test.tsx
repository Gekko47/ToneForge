import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createEmptyProfile } from "../../../../src/core/domain/StyleProfile";
import {
  createRecord,
  newProfileId,
  publishDraft,
  updateDraft,
  type ProfileRecord,
} from "../../../../src/core/domain/ProfileRecord";
import ProfileRecordSection from "../../../../src/taskpane/components/ProfileRecordSection";
import { AnnouncementProvider } from "../../../../src/taskpane/shell/announcementContext";

const STAMP = "2026-01-01T00:00:00.000Z";

function record(): ProfileRecord {
  return createRecord(newProfileId(), "House", STAMP, createEmptyProfile("House", 1));
}

function published(): ProfileRecord {
  return publishDraft(record(), STAMP).record;
}

function draftOf(rec: ProfileRecord) {
  const draft = rec.draft;
  if (!draft) throw new Error("expected the record to have a draft");
  return draft;
}

/**
 * A record with two published versions, so comparison is meaningful.
 *
 * The second version needs a real `updateDraft` first. Publishing promotes the
 * draft in place rather than minting a new number, so republishing an unchanged
 * draft is the same version republished — which is why the fixture cannot fake a
 * second version by swapping the draft's fields behind the record's back.
 */
function twicePublished(): ProfileRecord {
  const first = published();
  const edited = updateDraft(first, { ...draftOf(first), name: "House v2" }, STAMP).record;
  return publishDraft(edited, STAMP).record;
}

describe("ProfileRecordSection", () => {
  it("reports an empty state truthfully when nothing is published", async () => {
    const user = userEvent.setup();
    render(<ProfileRecordSection record={record()} onChange={vi.fn()} />);

    expect(screen.getByTestId("record-summary")).toHaveTextContent("Draft: revision 1");
    expect(screen.getByTestId("record-summary")).toHaveTextContent("Published versions: 0");
    // The empty state must say what the user can actually do about it, and the
    // audit trail must offer the way back that publishing alone could not.
    expect(screen.getByText(/No published versions yet\./)).toBeInTheDocument();
    // The trail is collapsed by default, so the route back is one click away
    // rather than rendered in full.
    await user.click(screen.getByRole("button", { name: /Show all revisions/ }));
    expect(
      screen.getByRole("button", { name: /recall revision 1 as a new draft/i }),
    ).toBeInTheDocument();
    // The creation is already revision 1, so the trail is not empty.
    expect(screen.queryByText("No revisions recorded yet.")).not.toBeInTheDocument();
  });

  it("disables publish and discard when there is no draft and links both to the visible reason", () => {
    const discarded = { ...published(), draft: null };
    render(<ProfileRecordSection record={discarded} onChange={vi.fn()} />);

    const reason = screen.getByText("Create or edit a draft to publish or discard.");
    expect(reason).toHaveAttribute("id");
    const publish = screen.getByRole("button", { name: "Publish draft" });
    const discard = screen.getByRole("button", { name: "Discard draft" });
    expect(publish).toBeDisabled();
    expect(discard).toBeDisabled();
    [publish, discard].forEach((control) => {
      const describedBy = control.getAttribute("aria-describedby");
      expect(describedBy).toBe(reason.id);
      expect(document.getElementById(describedBy ?? "")).toBe(reason);
    });
    expect(publish).toHaveAccessibleDescription("Create or edit a draft to publish or discard.");
    expect(discard).toHaveAccessibleDescription("Create or edit a draft to publish or discard.");
  });

  it("publishes a draft and announces the new revision through the shell region", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <AnnouncementProvider>
        <ProfileRecordSection record={record()} onChange={onChange} />
      </AnnouncementProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Publish draft" }));

    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0]?.[0] as ProfileRecord;
    expect(next.published).toHaveLength(1);
    expect(next.activePublishedRevision).toBe(next.published[0]?.revision);

    const statuses = within(container).getAllByRole("status");
    expect(statuses).toHaveLength(1);
    expect(statuses[0]).toHaveAttribute("aria-live", "polite");
    expect(statuses[0]).toHaveAttribute("data-shell-announcement", "true");
    await waitFor(() => expect(statuses[0]).toHaveTextContent("Draft published."));
  });

  it("marks the active published version instead of offering to activate it", () => {
    const rec = published();
    render(<ProfileRecordSection record={rec} onChange={vi.fn()} />);

    const list = screen.getByRole("list", { name: "Published versions" });
    expect(within(list).getByText("Active version")).toBeInTheDocument();
    expect(
      within(list).queryByRole("button", {
        name: `Activate published revision ${rec.published[0]?.revision}`,
      }),
    ).not.toBeInTheDocument();
  });

  it("activates an older published version on explicit request", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const rec = published();
    // A real edit before the second publish: publishing promotes the draft in
    // place, so swapping the draft's fields without going through `updateDraft`
    // would leave the record claiming a revision it never assigned.
    const second = publishDraft(
      updateDraft(rec, { ...draftOf(rec), name: "House v2" }, STAMP).record,
      STAMP,
    ).record;
    const firstRevision = second.published[0]?.revision ?? 0;
    const latest = second.published[second.published.length - 1]?.revision ?? 0;

    render(<ProfileRecordSection record={second} onChange={onChange} />);
    await user.click(
      screen.getByRole("button", { name: `Activate published revision ${firstRevision}` }),
    );

    const next = onChange.mock.calls[0]?.[0] as ProfileRecord;
    expect(next.activePublishedRevision).toBe(firstRevision);
    expect(latest).not.toBe(firstRevision);
    // Activation never rewrites the immutable published list.
    expect(next.published).toEqual(second.published);
  });

  it("restores a published version as a new draft", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const rec = published();
    const target = rec.published[0]?.revision ?? 0;

    render(<ProfileRecordSection record={rec} onChange={onChange} />);
    await user.click(
      screen.getByRole("button", { name: `Restore published revision ${target} as a draft` }),
    );

    const next = onChange.mock.calls[0]?.[0] as ProfileRecord;
    expect(next.draft).not.toBeNull();
    // The restored content is a new draft, not a rewind of the published list.
    expect(next.published).toEqual(rec.published);
    expect(next.revisions[next.revisions.length - 1]?.action).toBe("restored");
  });

  it("discards the draft while keeping every published version", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const rec = published();

    render(<ProfileRecordSection record={rec} onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: "Discard draft" }));

    const next = onChange.mock.calls[0]?.[0] as ProfileRecord;
    expect(next.draft).toBeNull();
    expect(next.published).toEqual(rec.published);
  });

  it("keeps the audit trail collapsed until it is asked for", () => {
    // The trail is collapsed by default: a long-lived record accumulates a
    // revision per save, and rendering all of them pushed the editor's own
    // controls below the fold.
    render(<ProfileRecordSection record={published()} onChange={vi.fn()} />);

    const toggle = screen.getByRole("button", { name: /Show all revisions/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("list", { name: "Revision audit trail" })).toBeNull();
    // The count is stated even while collapsed, so hiding the rows never
    // hides the fact that there are any.
    expect(toggle).toHaveTextContent("2");
  });

  it("lists the audit trail newest first with each action spelled out", async () => {
    const user = userEvent.setup();
    const rec = published();
    render(<ProfileRecordSection record={rec} onChange={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /Show all revisions/ }));

    const trail = within(screen.getByRole("list", { name: "Revision audit trail" })).getAllByRole(
      "listitem",
    );
    expect(trail[0]).toHaveTextContent("published");
    expect(trail[trail.length - 1]).toHaveTextContent("Profile created.");
    expect(trail).toHaveLength(2);
  });

  it("offers a side-by-side comparison only once two versions exist", () => {
    const { rerender } = render(<ProfileRecordSection record={published()} onChange={vi.fn()} />);
    expect(screen.queryByRole("region", { name: "Profile history comparison" })).toBeNull();

    rerender(<ProfileRecordSection record={twicePublished()} onChange={vi.fn()} />);
    expect(screen.getByRole("region", { name: "Profile history comparison" })).toBeInTheDocument();
  });

  it("states why Recall is disabled in visible text, not in a tooltip", async () => {
    const user = userEvent.setup();
    render(<ProfileRecordSection record={record()} onChange={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /Show all revisions/ }));

    const recall = screen.getByRole("button", { name: /recall revision 1 as a new draft/i });
    // Revision 1 is the draft, so recalling it would copy it onto itself.
    expect(recall).toBeDisabled();
    // A disabled button can be neither hovered nor focused, so its reason has
    // to be visible text that the button points at.
    expect(recall).not.toHaveAttribute("title");
    const describedBy = recall.getAttribute("aria-describedby");
    expect(describedBy).not.toBeNull();
    const reason = document.getElementById(describedBy ?? "");
    expect(reason).not.toBeNull();
    expect(reason).toHaveTextContent(/already the current draft/i);
  });

  it("leaves an enabled Recall undescribed, because the trail prose says what it does", async () => {
    const user = userEvent.setup();
    render(<ProfileRecordSection record={twicePublished()} onChange={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /Show all revisions/ }));

    // Revision 1 is audited twice — created, then published — so the trail holds
    // two rows for it. Both are non-draft rows and must stay undescribed.
    const recalls = screen.getAllByRole("button", { name: /recall revision 1 as a new draft/i });
    expect(recalls.length).toBeGreaterThan(0);
    recalls.forEach((recall) => {
      expect(recall).toBeEnabled();
      expect(recall).not.toHaveAttribute("aria-describedby");
    });
  });

  it("puts status and Discard above the body and Publish in the sticky bar", () => {
    render(<ProfileRecordSection record={record()} onChange={vi.fn()} />);

    const bodyStart = screen.getByText("Revision audit trail");
    const hint = screen.getByText(/Publishing creates a new immutable version/);
    const discard = screen.getByRole("button", { name: "Discard draft" });
    expect(hint.compareDocumentPosition(bodyStart) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      discard.compareDocumentPosition(bodyStart) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    const publish = screen.getByRole("button", { name: "Publish draft" });
    const summary = screen.getByText("Draft r1 ready to publish.");
    expect(summary.parentElement?.contains(publish)).toBe(true);
    expect(
      summary.compareDocumentPosition(publish) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      bodyStart.compareDocumentPosition(publish) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});
