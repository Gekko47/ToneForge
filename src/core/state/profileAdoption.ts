/**
 * Apply one `update_profile` patch to the active profile through the single
 * profile update path (Batch 26): `updateDraft` assigns the next revision and
 * audit entry, and `saveProfileRecord` persists it. No document text changes.
 */
import { effectiveProfile, updateDraft, type ProfileRecord } from "../domain/ProfileRecord";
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
 * Apply a patch to the active profile's effective style and save the new draft
 * revision. Returns the unchanged record when the patch changes nothing.
 */
export function applyProfileAdoptionPatch(patch: SparseProfilePatch, now: string): ProfileRecord {
  const record = activeRecord();
  const base = effectiveProfile(record);
  if (base === null) throw new Error("The active profile has no draft or published version.");
  const patched = applyProfilePatch(base, patch);
  if (JSON.stringify(patched) === JSON.stringify(base)) return record;
  const { record: updated } = updateDraft(record, patched, now);
  saveProfileRecord(updated);
  return updated;
}
