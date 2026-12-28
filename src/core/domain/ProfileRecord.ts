import { v4 as uuidv4 } from "uuid";
import { StyleProfileSchema, type ProfileKind, type StyleProfile } from "./StyleProfile";
import {
  ProfileRecordSchema,
  type ProfileRecord,
  type ProfileRevision,
  type ProfileRevisionView,
  type PublishedVersion,
} from "./profileRecordSchema";
import {
  createProfileSnapshotRef,
  materialiseSnapshotProfile,
  type ProfileSnapshotRef,
} from "./profileSnapshot";

export {
  PROFILE_REVISION_ACTIONS,
  ProfileRecordSchema,
  ProfileRecordV16Schema,
  ProfileRevisionActionSchema,
  ProfileRevisionSchema,
  PublishedVersionSchema,
  PublishedVersionV16Schema,
  ProfileRevisionV16Schema,
  convertProfileRecordToV17,
  type ProfileRecord,
  type ProfileRecordV16,
  type ProfileRevision,
  type ProfileRevisionAction,
  type ProfileRevisionView,
  type ProfileRevisionV16,
  type PublishedVersion,
  type PublishedVersionView,
  type PublishedVersionV16,
} from "./profileRecordSchema";
export { ProfileSnapshotRefSchema, type ProfileSnapshotRef } from "./profileSnapshot";

/**
 * The single persisted record for one style profile.
 *
 * A record owns everything about a profile: its identity, the one editable
 * draft, the immutable published versions, and the full revision audit trail.
 * Nothing else stores profile data, so there is exactly one write path and no
 * two structures that can disagree.
 *
 * Revisions are plain monotonically increasing integers. A snapshot carries its
 * own revision number, so a stored revision is self-identifying and a
 * ChangePlan can cite the exact revision it was built from.
 */

/** Newest revisions always retained before published versions are protected. */
export const REVISION_RETENTION_CAP = 20;

export function newProfileId(): string {
  return uuidv4();
}

export interface RecordTransition {
  record: ProfileRecord;
  revision: ProfileRevisionView;
}

function viewOf(entry: ProfileRevision, profile: StyleProfile): ProfileRevisionView {
  return {
    revision: entry.revision,
    at: entry.at,
    action: entry.action,
    detail: entry.detail,
    profile,
  };
}

function snapshotRef(base: StyleProfile, profile: StyleProfile): ProfileSnapshotRef {
  return createProfileSnapshotRef(base, profile);
}

/**
 * Append one audit entry, applying the retention cap. The cap keeps the newest
 * `cap` entries and never drops an entry whose revision is a published
 * version, so an approved version always remains auditable.
 *
 * `bumpNextRevision` is false for publishing, because publishing does not create
 * a new revision: it promotes the draft that already has one. Bumping there would
 * leave a gap in the sequence — publish r4, then the next edit would be r6.
 */
function append(
  record: ProfileRecord,
  entry: ProfileRevision,
  cap: number = REVISION_RETENTION_CAP,
  bumpNextRevision = true,
): ProfileRecord {
  const revisions = [...record.revisions, entry];
  const recentFrom = Math.max(0, revisions.length - cap);
  const protectedNumbers = new Set(record.published.map((entry_) => entry_.revision));
  const trimmed = revisions.filter(
    (candidate, index) => index >= recentFrom || protectedNumbers.has(candidate.revision),
  );
  return ProfileRecordSchema.parse({
    ...record,
    revisions: trimmed,
    nextRevision: bumpNextRevision ? record.nextRevision + 1 : record.nextRevision,
    updatedAt: entry.at,
  });
}

/** Create a record, optionally seeding a first draft, and record revision 1. */
export function createRecord(
  id: string,
  name: string,
  now: string,
  seed?: StyleProfile,
  kind: ProfileKind = seed?.kind ?? "deterministic",
): ProfileRecord {
  const base = ProfileRecordSchema.parse({
    id,
    name,
    kind,
    draft: null,
    baseProfile: null,
    published: [],
    revisions: [],
    activePublishedRevision: null,
    nextRevision: 1,
    createdAt: now,
    updatedAt: now,
  });
  if (!seed) return base;

  // Forced onto the seed, so a new record and its first profile agree. Later the
  // profile's own kind is the one that counts: a draft can gain the other half.
  const profile = StyleProfileSchema.parse({ ...seed, id, revision: 1, kind, updatedAt: now });
  const entry: ProfileRevision = {
    revision: 1,
    at: now,
    action: "created",
    detail: "Profile created.",
    profile: snapshotRef(profile, profile),
  };
  return append({ ...base, draft: profile, baseProfile: profile }, entry);
}

/**
 * Apply an edit to the draft. The draft always moves to the next revision, so
 * the audit trail records every save. Published versions are never touched.
 */
export function updateDraft(
  record: ProfileRecord,
  next: StyleProfile,
  now: string,
): RecordTransition {
  const revision = record.nextRevision;
  const profile = StyleProfileSchema.parse({
    ...next,
    id: record.id,
    name: next.name.trim() || record.name,
    revision,
    updatedAt: now,
  });
  const baseProfile = record.baseProfile ?? profile;
  const entry: ProfileRevision = {
    revision,
    at: now,
    action: "draft-updated",
    detail: "Draft saved.",
    profile: snapshotRef(baseProfile, profile),
  };
  return {
    record: append({ ...record, baseProfile, draft: profile, name: profile.name }, entry),
    revision: viewOf(entry, profile),
  };
}

/**
 * Fold an edit into the newest draft revision instead of adding another.
 *
 * Only for an editor that saves each control as it changes, and only for a
 * revision it made itself while it stayed open: no review can have cited that
 * number yet. Anything else becomes an ordinary new revision.
 */
export function amendDraft(
  record: ProfileRecord,
  next: StyleProfile,
  now: string,
): RecordTransition {
  const last = record.revisions.at(-1);
  if (last?.action !== "draft-updated" || last.revision !== record.draft?.revision) {
    return updateDraft(record, next, now);
  }
  const revisions = record.revisions.slice(0, -1);
  return updateDraft({ ...record, revisions, nextRevision: last.revision }, next, now);
}

/**
 * Publish the current draft in place and activate it.
 *
 * Publishing does **not** create a new revision. The draft already carries a
 * number that identifies its content, and the deterministic review cites that
 * number; minting a second number for the same content would mean the revision a
 * plan was built from and the revision the user approved were different labels
 * for one thing. So the draft is promoted at its own revision, and the next
 * *edit* — not the publish — starts the next number.
 *
 * Two consequences, both deliberate:
 *
 * - Publishing twice at the same revision **replaces** the earlier published
 *   entry rather than appending a second copy. Two entries claiming to be r4
 *   with different timestamps would be indistinguishable to a reader.
 * - The audit trail may therefore hold two entries for one revision (the
 *   `draft-updated` that created it and the `published` that promoted it).
 *   A revision number identifies a *version of the content*, not a single event.
 */
export function publishDraft(record: ProfileRecord, now: string): RecordTransition {
  const draft = record.draft;
  if (!draft) throw new Error("Cannot publish a profile without a draft");

  const revision = draft.revision;
  const profile = StyleProfileSchema.parse({ ...draft, revision, updatedAt: now });
  const baseProfile = record.baseProfile ?? profile;
  const ref = snapshotRef(baseProfile, profile);
  const version: PublishedVersion = { revision, at: now, profile: ref };
  const entry: ProfileRevision = {
    revision,
    at: now,
    action: "published",
    detail: `Revision ${revision} published.`,
    profile: ref,
  };
  const published = [...record.published.filter((item) => item.revision !== revision), version];

  return {
    record: append(
      {
        ...record,
        baseProfile,
        draft: profile,
        published,
        activePublishedRevision: revision,
      },
      entry,
      REVISION_RETENTION_CAP,
      false,
    ),
    revision: viewOf(entry, profile),
  };
}

/** Activate a published version. Throws if that revision was never published. */
export function activatePublished(
  record: ProfileRecord,
  revision: number,
  now: string,
): RecordTransition {
  const version = record.published.find((entry) => entry.revision === revision);
  if (!version) throw new Error(`Published revision ${revision} is unknown`);

  const profile = materialiseProfile(record, version.profile);
  const baseProfile = record.baseProfile ?? profile;
  const entry: ProfileRevision = {
    revision: record.nextRevision,
    at: now,
    action: "activated",
    detail: `Revision ${revision} activated.`,
    profile: snapshotRef(baseProfile, profile),
  };
  return {
    record: append({ ...record, baseProfile, activePublishedRevision: revision }, entry),
    revision: viewOf(entry, profile),
  };
}

/** Clone a published version into a new editable draft. Published stays immutable. */
export function restoreAsDraft(
  record: ProfileRecord,
  revision: number,
  now: string,
): RecordTransition {
  const version = record.published.find((entry) => entry.revision === revision);
  if (!version) throw new Error(`Published revision ${revision} is unknown`);

  const next = record.nextRevision;
  const source = materialiseProfile(record, version.profile);
  const profile = StyleProfileSchema.parse({ ...source, revision: next, updatedAt: now });
  const baseProfile = record.baseProfile ?? profile;
  const entry: ProfileRevision = {
    revision: next,
    at: now,
    action: "restored",
    detail: `Revision ${revision} restored as a draft.`,
    profile: snapshotRef(baseProfile, profile),
  };
  return {
    record: append({ ...record, baseProfile, draft: profile }, entry),
    revision: viewOf(entry, profile),
  };
}

/**
 * Clone any audited revision into a new editable draft.
 *
 * `restoreAsDraft` can only reach published versions, so a profile that has
 * never been published — the normal state of a freshly created record — has no
 * way back to its own earlier content. Every entry in `revisions` already holds
 * a snapshot reference, so recall materialises from there instead of inventing
 * a second history.
 *
 * It creates a draft and nothing else. It does not activate anything: documents
 * are checked against the active published revision, and a recall that silently
 * promoted an old snapshot would change what the user was measured against
 * without their having published it. Publishing stays an explicit second step.
 */
export function recallRevisionAsDraft(
  record: ProfileRecord,
  revision: number,
  now: string,
): RecordTransition {
  const source = findRevision(record, revision);
  if (!source) throw new Error(`Revision ${revision} is not in this record's audit trail`);

  const next = record.nextRevision;
  const profile = StyleProfileSchema.parse({ ...source.profile, revision: next, updatedAt: now });
  const baseProfile = record.baseProfile ?? profile;
  const entry: ProfileRevision = {
    revision: next,
    at: now,
    action: "restored",
    detail: `Revision ${revision} recalled as a draft.`,
    profile: snapshotRef(baseProfile, profile),
  };
  return {
    record: append({ ...record, baseProfile, draft: profile }, entry),
    revision: viewOf(entry, profile),
  };
}

/** Discard the draft. The revision is still recorded so the trail stays complete. */
export function discardDraft(record: ProfileRecord, now: string): RecordTransition {
  const draft = record.draft;
  if (!draft) throw new Error("Cannot discard a profile without a draft");

  const baseProfile = record.baseProfile ?? draft;
  const entry: ProfileRevision = {
    revision: record.nextRevision,
    at: now,
    action: "draft-discarded",
    detail: "Draft discarded.",
    profile: snapshotRef(baseProfile, draft),
  };
  return {
    record: append({ ...record, baseProfile, draft: null }, entry),
    revision: viewOf(entry, draft),
  };
}

/** Materialise one stored snapshot reference against the record's base profile. */
export function materialiseProfile(record: ProfileRecord, ref: ProfileSnapshotRef): StyleProfile {
  const baseProfile = record.baseProfile;
  if (baseProfile === null) {
    throw new Error("Profile record has no base profile to materialise a snapshot against.");
  }
  return materialiseSnapshotProfile(baseProfile, ref);
}

/** A saved version keeps the name of its day. What is shown carries the present one. */
function named<T extends StyleProfile | null>(record: ProfileRecord, profile: T): T {
  if (profile === null || profile.name === record.name) return profile;
  return { ...profile, name: record.name };
}

/** The profile analysis consumes: the active published version, else the draft. */
export function effectiveProfile(record: ProfileRecord): StyleProfile | null {
  if (record.activePublishedRevision !== null) {
    const active = record.published.find((e) => e.revision === record.activePublishedRevision);
    if (active) return named(record, materialiseProfile(record, active.profile));
  }
  return named(record, record.draft);
}

/** The profile an editor shows: the newest draft, so an edit never starts from older text. */
export function editableProfile(record: ProfileRecord): StyleProfile | null {
  return named(record, record.draft) ?? effectiveProfile(record);
}

/**
 * The newest audit entry for a revision, with its snapshot materialised.
 *
 * Publishing no longer mints a new number, so one revision can have more than one
 * entry — the `draft-updated` that created it and the `published` that promoted
 * it. `find` would return whichever happened to be first, which is the *older*
 * event; the last match is the current state of that revision, which is what
 * recall needs to copy back into a draft.
 */
export function findRevision(
  record: ProfileRecord,
  revision: number,
): ProfileRevisionView | undefined {
  const entry = [...record.revisions].reverse().find((item) => item.revision === revision);
  if (!entry) return undefined;
  return viewOf(entry, materialiseProfile(record, entry.profile));
}
