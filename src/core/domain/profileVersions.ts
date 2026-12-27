/**
 * The three things an author does with a changed profile: use it now, undo it,
 * or go back to an earlier version (ADR-0195).
 *
 * `ProfileRecord` keeps the finer steps. These combine them so that one rule
 * always holds: reviews use the version in use, and an edit never reaches them
 * until the author presses *Use now*.
 */
import {
  activatePublished,
  amendDraft,
  discardDraft,
  publishDraft,
  recallRevisionAsDraft,
  updateDraft,
  type ProfileRecord,
} from "./ProfileRecord";
import type { StyleProfile } from "./StyleProfile";

/** True when the record holds edits that reviews do not use yet. */
export function hasUnusedDraft(record: ProfileRecord): boolean {
  return record.draft !== null && record.draft.revision !== record.activePublishedRevision;
}

/**
 * Save an edit without using it.
 *
 * A record that was never published is reviewed against its draft, so its
 * content becomes a version first. Otherwise the edit would take effect at once.
 *
 * `ownRevision` is the draft this visit to the page made. Its edits share one
 * revision; no review can have cited that number.
 */
export function saveEdit(
  record: ProfileRecord,
  next: StyleProfile,
  now: string,
  ownRevision: number | null = null,
): ProfileRecord {
  const base =
    record.activePublishedRevision === null && record.draft !== null
      ? publishDraft(record, now).record
      : record;
  const mine = ownRevision !== null && base.draft?.revision === ownRevision;
  return (mine ? amendDraft : updateDraft)(base, next, now).record;
}

/** Save a version and review against it from now on. */
export function putInUse(record: ProfileRecord, now: string): ProfileRecord {
  return publishDraft(record, now).record;
}

/** Drop the edits that are not in use. They stay in the history. */
export function undoEdits(record: ProfileRecord, now: string): ProfileRecord {
  if (!hasUnusedDraft(record) || record.activePublishedRevision === null) return record;
  return discardDraft(record, now).record;
}

/** Use an earlier version again, at once. Edits not in use are set aside, in the history. */
export function goBackTo(record: ProfileRecord, revision: number, now: string): ProfileRecord {
  if (record.published.some((entry) => entry.revision === revision)) {
    return { ...activatePublished(record, revision, now).record, draft: null };
  }
  return publishDraft(recallRevisionAsDraft(record, revision, now).record, now).record;
}

/** A name is a label, not a setting, so it changes at once and is not a version. */
export function renameRecord(record: ProfileRecord, name: string, now: string): ProfileRecord {
  const next = name.trim();
  if (next === "") throw new Error("A profile needs a name.");
  return {
    ...record,
    name: next,
    updatedAt: now,
    draft: record.draft === null ? null : { ...record.draft, name: next },
  };
}
