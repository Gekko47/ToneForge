/**
 * `ProfileRecord` schemas and the v16 whole-snapshot conversion (state v17).
 *
 * v17 stores compact snapshot references against one full base profile per
 * record. `ProfileRecordV16Schema` carries the pre-v17 whole profiles so the
 * shared state normalisers can convert every pre-v17 record instead of parsing
 * it against the ref-only schema and dropping it.
 */
import { z } from "zod";
import { ProfileKindSchema, StyleProfileSchema, type StyleProfile } from "./StyleProfile";
import {
  ProfileSnapshotRefSchema,
  createProfileSnapshotRef,
  type ProfileSnapshotRef,
} from "./profileSnapshot";

/** An approved, immutable published version. */
export const PublishedVersionSchema = z.object({
  revision: z.number().int().positive(),
  at: z.string().datetime(),
  profile: ProfileSnapshotRefSchema,
});

export type PublishedVersion = z.infer<typeof PublishedVersionSchema>;
export type PublishedVersionView = Omit<PublishedVersion, "profile"> & { profile: StyleProfile };

export const PROFILE_REVISION_ACTIONS = [
  "created",
  "draft-updated",
  "published",
  "activated",
  "restored",
  "draft-discarded",
] as const;

export const ProfileRevisionActionSchema = z.enum(PROFILE_REVISION_ACTIONS);
export type ProfileRevisionAction = z.infer<typeof ProfileRevisionActionSchema>;

/** One immutable audit entry holding a compact snapshot reference. */
export const ProfileRevisionSchema = z.object({
  revision: z.number().int().positive(),
  at: z.string().datetime(),
  action: ProfileRevisionActionSchema,
  detail: z.string(),
  profile: ProfileSnapshotRefSchema,
});

export type ProfileRevision = z.infer<typeof ProfileRevisionSchema>;
export type ProfileRevisionView = Omit<ProfileRevision, "profile"> & { profile: StyleProfile };

export const ProfileRecordSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1),
  kind: ProfileKindSchema.default("deterministic"),
  draft: StyleProfileSchema.nullable().default(null),
  /** The one full profile every stored snapshot delta in this record applies to. */
  baseProfile: StyleProfileSchema.nullable(),
  published: z.array(PublishedVersionSchema).default([]),
  revisions: z.array(ProfileRevisionSchema).default([]),
  activePublishedRevision: z.number().int().positive().nullable().default(null),
  nextRevision: z.number().int().positive().default(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type ProfileRecord = z.infer<typeof ProfileRecordSchema>;

// ---------------------------------------------------------------------------
// Pre-v17 whole-snapshot record shape
// ---------------------------------------------------------------------------

export const PublishedVersionV16Schema = z.object({
  revision: z.number().int().positive(),
  at: z.string().datetime(),
  profile: StyleProfileSchema,
});
export type PublishedVersionV16 = z.infer<typeof PublishedVersionV16Schema>;

export const ProfileRevisionV16Schema = z.object({
  revision: z.number().int().positive(),
  at: z.string().datetime(),
  action: ProfileRevisionActionSchema,
  detail: z.string(),
  profile: StyleProfileSchema,
});
export type ProfileRevisionV16 = z.infer<typeof ProfileRevisionV16Schema>;

export const ProfileRecordV16Schema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1),
  kind: ProfileKindSchema.default("deterministic"),
  draft: StyleProfileSchema.nullable().default(null),
  published: z.array(PublishedVersionV16Schema).default([]),
  revisions: z.array(ProfileRevisionV16Schema).default([]),
  activePublishedRevision: z.number().int().positive().nullable().default(null),
  nextRevision: z.number().int().positive().default(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ProfileRecordV16 = z.infer<typeof ProfileRecordV16Schema>;

/** Convert a whole-snapshot v16 record into the ref-only v17 shape. */
export function convertProfileRecordToV17(record: ProfileRecordV16): ProfileRecord {
  const base =
    record.draft ??
    record.revisions.at(-1)?.profile ??
    record.published.at(-1)?.profile ??
    record.revisions[0]?.profile ??
    record.published[0]?.profile ??
    null;
  const encode = (profile: StyleProfile): ProfileSnapshotRef =>
    createProfileSnapshotRef(base ?? profile, profile);
  return ProfileRecordSchema.parse({
    ...record,
    baseProfile: base,
    published: record.published.map((entry) => ({
      revision: entry.revision,
      at: entry.at,
      profile: encode(entry.profile),
    })),
    revisions: record.revisions.map((entry) => ({
      revision: entry.revision,
      at: entry.at,
      action: entry.action,
      detail: entry.detail,
      profile: encode(entry.profile),
    })),
  });
}
