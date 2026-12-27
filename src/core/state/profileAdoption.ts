/**
 * Apply one `update_profile` patch to the active profile through the single
 * profile update path (Batch 26): `updateDraft` assigns the next revision and
 * audit entry, and `saveProfileRecord` persists it. No document text changes.
 *
 * Analysis reads `effectiveProfile(record)`: the active published revision when
 * one exists, otherwise the draft. A draft-only record is therefore patched in
 * place. When a revision is active, adoption publishes the patched active
 * profile so the constraint takes effect immediately. Unpublished edits stay
 * unpublished, with the same choice added: without it, using them later would
 * silently undo what the author chose on the finding.
 */
import {
  effectiveProfile,
  publishDraft,
  updateDraft,
  type ProfileRecord,
} from "../domain/ProfileRecord";
import { applyProfilePatch, type SparseProfilePatch } from "../domain/StyleProfileVariants";
import { loadProfileRecord, loadState, saveProfileRecord } from "./persistence";

function activeRecord(): ProfileRecord {
  const recordId = loadState().activeProfileId;
  if (recordId === null) throw new Error("There is no active profile to update.");
  const record = loadProfileRecord(recordId);
  if (record === null) throw new Error("The active profile record could not be found.");
  return record;
}

/**
 * Apply a patch to the active profile's effective style and save the change.
 * Returns the unchanged record when the patch changes nothing.
 */
export function applyProfileAdoptionPatch(patch: SparseProfilePatch, now: string): ProfileRecord {
  const record = activeRecord();
  const base = effectiveProfile(record);
  if (base === null) throw new Error("The active profile has no draft or published version.");
  const patched = applyProfilePatch(base, patch);
  if (JSON.stringify(patched) === JSON.stringify(base)) return record;
  if (record.activePublishedRevision === null) {
    const { record: updated } = updateDraft(record, patched, now);
    saveProfileRecord(updated);
    return updated;
  }
  // A draft that is already a published version is not unpublished work.
  const unpublished = record.published.some((entry) => entry.revision === record.draft?.revision)
    ? null
    : record.draft;
  const drafted = updateDraft(record, patched, now).record;
  const published = publishDraft(drafted, now).record;
  const updated =
    unpublished === null
      ? published
      : updateDraft(
          { ...published, name: record.name, draft: unpublished },
          applyProfilePatch(unpublished, patch),
          now,
        ).record;
  saveProfileRecord(updated);
  return updated;
}
