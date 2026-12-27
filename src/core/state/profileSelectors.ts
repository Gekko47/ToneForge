import {
  effectiveProfile,
  materialiseProfile,
  type ProfileRecord,
  type ProfileRevisionView,
} from "../domain/ProfileRecord";
import type { GovernanceProfile } from "../domain/GovernanceProfile";
import { hasHalf, hasStyle, type ProfileHalf } from "../domain/profileHalves";
import type { StyleProfile } from "../domain/StyleProfile";
import type { PersistedState } from "./persistence";

/**
 * Pure read-only views over the saved profiles.
 *
 * They import no Office, LLM, or UI code, so they are unit testable directly
 * and cannot mutate persisted state.
 *
 * One profile is in use at a time, and it can hold a style, a tone or both. A
 * review therefore says which half it reads, and gets null when that half is
 * not set: default typography must never be checked as if someone chose it.
 *
 * This module and `persistence.ts` import each other's types, so a declaration
 * used above its definition can resolve to an uninitialised binding under the
 * CommonJS interop the build uses.
 */

export interface ProfileSummary {
  id: string;
  name: string;
  /** Revision analysis currently uses: active published, else the draft. */
  revision: number;
  publishedCount: number;
  hasDraft: boolean;
}

export function selectRecordSummary(record: ProfileRecord): ProfileSummary {
  const profile = effectiveProfile(record);
  return {
    id: record.id,
    name: record.name,
    revision: profile?.revision ?? 0,
    publishedCount: record.published.length,
    hasDraft: record.draft !== null,
  };
}

/** Every profile, for pickers, newest activity first. */
export function selectRecordList(state: PersistedState): ProfileSummary[] {
  return Object.values(state.profileRecords)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .map(selectRecordSummary);
}

/** The effective profile per record. */
export function selectAllProfiles(state: PersistedState): StyleProfile[] {
  return Object.values(state.profileRecords)
    .map((record) => effectiveProfile(record))
    .filter((profile): profile is StyleProfile => profile !== null);
}

/**
 * The record in use, or null.
 *
 * With none chosen it is the first one that has a style. A tone nobody chose is
 * never picked up this way, because learning a tone must not start using it.
 *
 * Callers that need the record rather than its effective profile — the profile
 * editor and the revision trail — must not go through `selectActiveProfile`,
 * which returns the published version and would hide the draft they are editing.
 */
export function selectActiveRecord(state: PersistedState): ProfileRecord | null {
  const chosen =
    state.activeProfileId === null ? undefined : state.profileRecords[state.activeProfileId];
  if (chosen !== undefined) return chosen;
  const firstWithStyle = Object.values(state.profileRecords).find((record) => {
    const profile = effectiveProfile(record);
    return profile !== null && hasStyle(profile);
  });
  return firstWithStyle ?? null;
}

/** The profile in use, or null when the half a review reads is not set in it. */
export function selectActiveProfile(
  state: PersistedState,
  half: ProfileHalf = "deterministic",
): StyleProfile | null {
  const record = selectActiveRecord(state);
  const profile = record === null ? null : effectiveProfile(record);
  return profile !== null && hasHalf(profile, half) ? profile : null;
}

/** The full audit trail for one profile, oldest revision first. */
export function selectRevisions(state: PersistedState, profileId: string): ProfileRevisionView[] {
  const record = state.profileRecords[profileId];
  if (record === undefined) return [];
  return record.revisions.map((entry) => ({
    revision: entry.revision,
    at: entry.at,
    action: entry.action,
    detail: entry.detail,
    profile: materialiseProfile(record, entry.profile),
  }));
}

/** Materialised revision snapshots for one record, for editor history views. */
export function revisionProfiles(record: ProfileRecord | null | undefined): StyleProfile[] {
  if (record === null || record === undefined) return [];
  return record.revisions.map((entry) => materialiseProfile(record, entry.profile));
}

/**
 * The governance policy governing a style profile, or null when none is stored.
 *
 * Keyed by the same id as the record. `saveProfileRecord` seeds one for every
 * record, so a null here means the record was never saved rather than that
 * policy is absent — a caller must handle the null as "no policy yet" and not
 * as "policy that permits everything".
 */
export function selectGovernancePolicy(
  state: PersistedState,
  styleProfileId: string,
): GovernanceProfile | null {
  return state.governanceProfiles[styleProfileId] ?? null;
}

/** Every version of a policy, oldest first, for the policy history view. */
export function selectGovernanceHistory(
  state: PersistedState,
  styleProfileId: string,
): GovernanceProfile[] {
  return state.governanceHistory[styleProfileId] ?? [];
}
