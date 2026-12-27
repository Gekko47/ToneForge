/** What can be done to a whole profile: make, copy, rename or delete one, and choose between them. */
import {
  createProfileRecord,
  createProfileRecordFrom,
  loadProfileRecord,
  loadState,
  removeProfile,
  saveProfileRecord,
  setActiveProfile,
} from "../../core/state";
import { editableProfile, type ProfileRecord } from "../../core/domain/ProfileRecord";
import { putInUse, renameRecord } from "../../core/domain/profileVersions";
import { withStyleOf } from "../../core/domain/profileHalves";
import type { StyleProfile } from "../../core/domain/StyleProfile";
import { selectActiveRecord } from "../../core/state/profileSelectors";

/** `base`, or `base 2`, `base 3` and so on when the name is already used. */
export function freeName(base: string, taken: readonly string[]): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  let count = 2;
  while (used.has(`${base} ${count}`)) count += 1;
  return `${base} ${count}`;
}

function takenNames(): string[] {
  return Object.values(loadState().profileRecords).map((record) => record.name);
}

function start(record: ProfileRecord, now: string): string {
  saveProfileRecord(putInUse(record, now));
  setActiveProfile(record.id);
  return record.name;
}

/** Make a profile and use it at once. Returns the name it was given. */
export function createAndUse(base: string, profile: StyleProfile): string {
  const now = new Date().toISOString();
  return start(createProfileRecord(freeName(base, takenNames()), now, profile), now);
}

/** Copy a profile with its protection, and use the copy. */
export function copyAndUse(id: string): string | null {
  const source = loadProfileRecord(id);
  const profile = source === null ? null : editableProfile(source);
  if (source === null || profile === null) return null;
  const now = new Date().toISOString();
  const name = freeName(`${source.name} copy`, takenNames());
  return start(createProfileRecordFrom(id, name, now, profile), now);
}

export function renameProfile(id: string, name: string): void {
  const record = loadProfileRecord(id);
  if (record !== null) saveProfileRecord(renameRecord(record, name, new Date().toISOString()));
}

/** Delete a profile. Returns the name of the one now in use, if any. */
export function deleteProfile(id: string): string | null {
  removeProfile(id);
  return selectActiveRecord(loadState())?.name ?? null;
}

/** Give a profile the style of `source`, keeping what makes it that profile. */
export function withStyle(profile: StyleProfile, source: StyleProfile): StyleProfile {
  const { id, name, revision, createdAt } = profile;
  return { ...withStyleOf(source, profile), id, name, revision, createdAt };
}
