import React from "react";
import { Button, Card, MessageBar } from "@fluentui/react-components";
import { useShellAnnouncer } from "../shell/announcementContext";
import {
  activatePublished,
  discardDraft,
  effectiveProfile,
  materialiseProfile,
  publishDraft,
  recallRevisionAsDraft,
  restoreAsDraft,
  type ProfileRecord,
} from "../../core/domain/ProfileRecord";
import { SECTION_COPY } from "../copy/sectionCopy";
import ProfileHistoryCompare from "./ProfileHistoryCompare";
import { DisclosurePanel, StickyActionBar } from "./common";

export interface ProfileRecordSectionProps {
  record: ProfileRecord;
  onChange: (record: ProfileRecord) => void;
  /**
   * Where this section's announcements go, when the page composes them.
   *
   * The pane's one polite live region lives above the shells (ADR-0062), so
   * this section never renders its own status region. On the Semantic Style
   * page that combined the record sentence with the learning status, the page
   * passes a setter here so it can fold both into one announcement; otherwise
   * the sentence goes straight to the shell controller.
   */
  onAnnounce?: (message: string) => void;
  /**
   * Called after a successful publish, so the page can sync its active profile.
   *
   * Publishing activates the published revision, so the page needs to know
   * which record was published to update its `activeId` and reflect the new
   * state. Without this, the page would not know a publish happened and the
   * ribbon and profile-changed signal would not fire.
   */
  onPublished?: (record: ProfileRecord) => void;
}

function dateLabel(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10);
}

/**
 * Profile record controls and revision audit trail.
 *
 * Publishing appends and activates an immutable version; activating an older
 * published revision is a separate explicit action. The audit trail lists every
 * recorded revision. Action outcomes are announced through the pane's single
 * shell live region (ADR-0062) — or handed to `onAnnounce` when the page
 * composes them — and only after an action, so assistive technology is not
 * interrupted on every render.
 */
export default function ProfileRecordSection({
  record,
  onChange,
  onAnnounce,
  onPublished,
}: ProfileRecordSectionProps): React.ReactNode {
  const announce = useShellAnnouncer();
  const [error, setError] = React.useState<string | null>(null);
  /**
   * Whether the full revision audit trail is expanded.
   *
   * Collapsed by default. A long-lived record accumulates a revision per save,
   * and rendering all of them pushed the editor's own controls below the fold.
   * Collapsed is the right default because the draft and the active published
   * version — the two things a user came to this tab for — are above it.
   */
  const [showAllRevisions, setShowAllRevisions] = React.useState(false);

  const active = effectiveProfile(record);
  const published = record.published;
  const total = published.length;
  const firstPublished = published[0];
  const lastPublished = published[published.length - 1];
  // Newest first: the most recent revision is what a reviewer cares about.
  const revisions = [...record.revisions].reverse();

  function commit(next: ProfileRecord, detail: string): void {
    onChange(next);
    setError(null);
    const message = `${detail} Now at revision ${next.nextRevision - 1}.`;
    if (onAnnounce !== undefined) onAnnounce(message);
    else announce(message);
  }

  function handlePublish(): void {
    try {
      const { record: published } = publishDraft(record, new Date().toISOString());
      commit(published, "Draft published.");
      onPublished?.(published);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function handleActivate(revision: number): void {
    try {
      commit(
        activatePublished(record, revision, new Date().toISOString()).record,
        `Revision ${revision} activated.`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function handleRestore(revision: number): void {
    try {
      commit(
        restoreAsDraft(record, revision, new Date().toISOString()).record,
        `Revision ${revision} restored as a draft.`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function handleDiscard(): void {
    try {
      commit(discardDraft(record, new Date().toISOString()).record, "Draft discarded.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function handleRecall(revision: number): void {
    try {
      commit(
        recallRevisionAsDraft(record, revision, new Date().toISOString()).record,
        `Revision ${revision} recalled as a draft. Publish it to check documents against it.`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <section aria-labelledby="profile-record-heading">
      <Card className="tf-section" appearance="subtle">
        <h2 id="profile-record-heading">Profile revisions</h2>
        <p className="tf-sub">{SECTION_COPY["profileRecord.revisions"].thesis}</p>

        <p className="tf-sub" data-testid="record-summary">
          Draft: {record.draft ? `revision ${record.draft.revision}` : "none"} · Published versions:{" "}
          {total} · Active revision: {active ? active.revision : "—"}
        </p>

        {/*
          Status and the destructive/cancel action sit above the body they
          affect, not beside Publish. The body below is the workspace; the
          primary progression is alone in the sticky bar at the bottom.
        */}
        {error && (
          <MessageBar intent="error" role="alert">
            {error}
          </MessageBar>
        )}

        <p id="publish-draft-hint" className="tf-sub">
          {record.draft
            ? "Publishing creates a new immutable version and activates it."
            : "Create or edit a draft to publish or discard."}
        </p>

        <div className="tf-lifecycle-actions">
          <Button
            onClick={handleDiscard}
            disabled={!record.draft}
            aria-describedby={record.draft ? undefined : "publish-draft-hint"}
          >
            Discard draft
          </Button>
        </div>

        {total === 0 ? (
          <p className="tf-sub">
            No published versions yet. Reviews use the draft; <strong>Recall</strong> below makes a
            draft.
          </p>
        ) : (
          <ul aria-label="Published versions" className="tf-published-list">
            {published.map((entry, index) => {
              const isActive = entry.revision === record.activePublishedRevision;
              return (
                <li key={entry.revision} className="tf-published-item">
                  <span>
                    Revision {entry.revision} · {dateLabel(entry.at)} · version {index + 1} of{" "}
                    {total}
                  </span>
                  {isActive ? (
                    <span className="tf-published-active">Active version</span>
                  ) : (
                    <Button
                      onClick={() => handleActivate(entry.revision)}
                      aria-label={`Activate published revision ${entry.revision}`}
                    >
                      Activate
                    </Button>
                  )}
                  <Button
                    onClick={() => handleRestore(entry.revision)}
                    aria-label={`Restore published revision ${entry.revision} as a draft`}
                  >
                    Restore as draft
                  </Button>
                </li>
              );
            })}
          </ul>
        )}

        <section aria-labelledby="revision-trail-heading">
          <h3 id="revision-trail-heading">Revision audit trail</h3>
          <p className="tf-sub">Recall copies a revision into a draft; publish to activate.</p>
          {/*
          The trail is collapsed by default and the count is stated before it is
          hidden. A record with twenty revisions pushed the Typography and House
          style controls below the fold, and a list nobody scrolls to is the
          same as a list that is not there — so the count is always visible even
          when the rows are not.
        */}
          {revisions.length === 0 ? (
            <p className="tf-sub">No revisions recorded yet.</p>
          ) : (
            <DisclosurePanel
              title={showAllRevisions ? "Hide revisions" : "Show all revisions"}
              headerSlot={<span>{revisions.length}</span>}
              open={showAllRevisions}
              onToggle={setShowAllRevisions}
            >
              <ol aria-label="Revision audit trail" className="tf-revision-list">
                {revisions.map((entry) => {
                  const isCurrentDraft = record.draft?.revision === entry.revision;
                  const disabledReasonId = `recall-disabled-reason-${entry.revision}`;
                  return (
                    <li
                      key={`${entry.revision}-${entry.action}-${entry.at}`}
                      className="tf-published-item"
                    >
                      <span>
                        Revision {entry.revision} · {dateLabel(entry.at)} · {entry.detail}
                      </span>
                      <Button
                        onClick={() => handleRecall(entry.revision)}
                        disabled={isCurrentDraft}
                        aria-label={`Recall revision ${entry.revision} as a new draft`}
                        aria-describedby={isCurrentDraft ? disabledReasonId : undefined}
                      >
                        Recall
                      </Button>
                      {/*
                        The disabled reason is visible text, not a `title`.

                        A disabled button can be neither hovered nor focused, so a
                        tooltip on it is never readable. The enabled case needs no
                        help either: the paragraph above this trail already says
                        what Recall does.
                      */}
                      {isCurrentDraft ? (
                        <span id={disabledReasonId} className="tf-sub">
                          This revision is already the current draft, so there is nothing to recall.
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            </DisclosurePanel>
          )}
        </section>

        {total > 1 && firstPublished && lastPublished ? (
          <ProfileHistoryCompare
            left={materialiseProfile(record, firstPublished.profile)}
            right={materialiseProfile(record, lastPublished.profile)}
            leftLabel={`First published (r${firstPublished.revision})`}
            rightLabel={`Latest published (r${lastPublished.revision})`}
          />
        ) : null}

        <StickyActionBar
          summary={
            record.draft
              ? `Draft r${record.draft.revision} ready to publish.`
              : "No draft ready to publish."
          }
        >
          <Button
            appearance="primary"
            onClick={handlePublish}
            disabled={!record.draft}
            aria-describedby="publish-draft-hint"
          >
            Publish draft
          </Button>
        </StickyActionBar>
      </Card>
    </section>
  );
}
