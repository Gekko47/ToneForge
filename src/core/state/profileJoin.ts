/**
 * State v17 -> v18: one saved profile where there were two (ADR-0194).
 *
 * v17 kept Style and Tone profiles in separate maps, each with its own active
 * id and history. The pair in use becomes one profile. Every other profile
 * keeps its record, its other half "not set". Nothing is dropped, and reviews
 * judge against the same settings after the move as before it.
 */
import type { GovernanceProfile } from "../domain/GovernanceProfile";
import {
  effectiveProfile,
  materialiseProfile,
  newProfileId,
  ProfileRecordSchema,
  type ProfileRecord,
  type ProfileRevisionAction,
} from "../domain/ProfileRecord";
import { withTone, type ProfileHalf } from "../domain/profileHalves";
import { createProfileSnapshotRef } from "../domain/profileSnapshot";
import type { StyleProfile } from "../domain/StyleProfile";
import type { SemanticSampleEvidence } from "../domain/SemanticReviewSession";
import { logger } from "../../shared/utils/logger";
import type { PersistedState } from "./persistence";

/** What every migration step up to v17 produces. */
export interface TwoStoreState extends PersistedState {
  semanticProfileRecords: Record<string, ProfileRecord>;
  activeSemanticProfileId: string | null;
}

type Snapshot = StyleProfile | null;

interface HistoryEvent {
  half: ProfileHalf;
  at: string;
  action: ProfileRevisionAction;
  detail: string;
  profile: StyleProfile;
  /** False for a published version whose own trail entry is gone. */
  inTrail: boolean;
  isPublishedVersion: boolean;
}

interface SavedVersion {
  revision: number;
  at: string;
  profile: StyleProfile;
}

const HALF_LABELS: Record<ProfileHalf, string> = { deterministic: "Style", semantic: "Tone" };

function of(half: ProfileHalf, profile: Snapshot): Snapshot {
  return profile === null ? null : { ...profile, kind: half };
}

function combine(style: Snapshot, tone: Snapshot): Snapshot {
  if (style === null) return tone;
  if (tone === null) return style;
  const styleMeasured = Object.values(style.measured).some((value) => value !== null);
  return {
    ...withTone(style, tone.semantic),
    measured: styleMeasured ? style.measured : tone.measured,
    sourceSampleIds: [...new Set([...style.sourceSampleIds, ...tone.sourceSampleIds])],
  };
}

function sameContent(left: StyleProfile, right: StyleProfile): boolean {
  const content = (profile: StyleProfile) =>
    JSON.stringify({ ...profile, revision: 0, updatedAt: "" });
  return content(left) === content(right);
}

/** Everything that happened to one record, oldest first. */
function eventsOf(record: ProfileRecord, half: ProfileHalf): HistoryEvent[] {
  const trail = record.revisions.map((entry, index) => ({
    half,
    at: entry.at,
    action: entry.action,
    detail: `${HALF_LABELS[half]}: ${entry.detail}`,
    profile: { ...materialiseProfile(record, entry.profile), kind: half },
    inTrail: true,
    isPublishedVersion:
      entry.action === "published" &&
      record.published.some((version) => version.revision === entry.revision) &&
      !record.revisions
        .slice(index + 1)
        .some((later) => later.action === "published" && later.revision === entry.revision),
  }));
  const missing = record.published
    .filter(
      (version) =>
        !record.revisions.some(
          (entry) => entry.action === "published" && entry.revision === version.revision,
        ),
    )
    .map((version) => ({
      half,
      at: version.at,
      action: "published" as const,
      detail: "",
      profile: { ...materialiseProfile(record, version.profile), kind: half },
      inTrail: false,
      isPublishedVersion: true,
    }));
  return [...trail, ...missing].sort((a, b) => a.at.localeCompare(b.at));
}

/**
 * Join one Style record and one Tone record, keeping the Style record's id and
 * name because its protection policy is stored under that id.
 *
 * Each history entry pairs its own half with what the other half held at that
 * moment, so going back to it restores the profile as it then was. New numbers
 * start above every old one, so an approval that cites an old revision can
 * never match different content.
 */
export function joinRecords(style: ProfileRecord, tone: ProfileRecord): ProfileRecord {
  let next = Math.max(style.nextRevision, tone.nextRevision);
  const trail: (SavedVersion & { action: ProfileRevisionAction; detail: string })[] = [];
  const published: SavedVersion[] = [];
  const numbered = (profile: StyleProfile): StyleProfile => ({
    ...profile,
    id: style.id,
    revision: next,
  });

  const latest: Record<ProfileHalf, Snapshot> = { deterministic: null, semantic: null };
  const inUse: Record<ProfileHalf, Snapshot> = { deterministic: null, semantic: null };
  [...eventsOf(style, "deterministic"), ...eventsOf(tone, "semantic")]
    .sort((a, b) => a.at.localeCompare(b.at))
    .forEach((event) => {
      const { half, at, action, detail } = event;
      const other = half === "semantic" ? "deterministic" : "semantic";
      const released = action === "published" || action === "activated";
      const beside = released ? (inUse[other] ?? latest[other]) : latest[other];
      const halves = { [half]: event.profile, [other]: beside } as Record<ProfileHalf, Snapshot>;
      const profile = numbered(combine(halves.deterministic, halves.semantic) ?? event.profile);
      if (event.inTrail) trail.push({ revision: next, at, action, detail, profile });
      if (event.isPublishedVersion) published.push({ revision: next, at, profile });
      next += 1;
      if (released) inUse[half] = event.profile;
      if (action === "draft-discarded") latest[half] = inUse[half];
      else if (action !== "activated") latest[half] = event.profile;
    });

  const at = style.updatedAt > tone.updatedAt ? style.updatedAt : tone.updatedAt;
  const styleNow = of("deterministic", effectiveProfile(style));
  const toneNow = of("semantic", effectiveProfile(tone));
  const now = combine(styleNow, toneNow);
  const anyPublished =
    style.activePublishedRevision !== null || tone.activePublishedRevision !== null;
  const edited =
    style.draft === null && tone.draft === null
      ? null
      : combine(
          of("deterministic", style.draft) ?? styleNow,
          of("semantic", tone.draft) ?? toneNow,
        );
  let draft: Snapshot = null;
  let active: number | null = null;
  if (now !== null) {
    const profile = numbered(now);
    trail.push({
      revision: next,
      at,
      action: anyPublished ? "published" : "draft-updated",
      detail: `Style and tone joined. The tone profile was “${tone.name}”.`,
      profile,
    });
    if (anyPublished) {
      published.push({ revision: next, at, profile });
      active = next;
    }
    next += 1;
    if (edited !== null && sameContent(edited, now)) draft = profile;
  }
  if (edited !== null && draft === null) {
    draft = numbered(edited);
    trail.push({
      revision: next,
      at,
      action: "draft-updated",
      detail: "Changes not in use yet, kept as they were.",
      profile: draft,
    });
    next += 1;
  }

  const base = draft ?? trail.at(-1)?.profile ?? published.at(-1)?.profile ?? null;
  const stored = <T extends SavedVersion>(entry: T) => ({
    ...entry,
    profile: createProfileSnapshotRef(base ?? entry.profile, entry.profile),
  });
  return ProfileRecordSchema.parse({
    id: style.id,
    name: style.name,
    kind: now?.kind ?? "combined",
    draft,
    baseProfile: base,
    published: published.map(stored),
    revisions: trail.map(stored),
    activePublishedRevision: active,
    nextRevision: next,
    createdAt: style.createdAt < tone.createdAt ? style.createdAt : tone.createdAt,
    updatedAt: at,
  });
}

/** Rebuild a record so every snapshot in it says it holds only `half`. */
function onlyHalf(record: ProfileRecord, half: ProfileHalf, id = record.id): ProfileRecord {
  const set = (profile: StyleProfile): StyleProfile => ({ ...profile, id, kind: half });
  const base = record.baseProfile === null ? null : set(record.baseProfile);
  const stored = <T extends ProfileRecord["published"][number]>(entry: T): T => {
    const profile = set(materialiseProfile(record, entry.profile));
    return { ...entry, profile: createProfileSnapshotRef(base ?? profile, profile) };
  };
  return ProfileRecordSchema.parse({
    ...record,
    id,
    kind: half,
    draft: record.draft === null ? null : set(record.draft),
    baseProfile: base,
    published: record.published.map(stored),
    revisions: record.revisions.map(stored),
  });
}

/** Run `attempt`, or say so and use `fallback`: a record that cannot be rebuilt is kept as it is. */
function orKeep<T>(attempt: () => T, fallback: T): T {
  try {
    return attempt();
  } catch (error: unknown) {
    logger.warn("A saved profile could not be rebuilt and was kept as it is", {
      errorType: error instanceof Error ? error.name : "Unknown",
    });
    return fallback;
  }
}

/** The policy's copy of the style follows the profile, as every save makes it. */
function refreshPolicy(state: PersistedState, record: ProfileRecord): void {
  const policy = state.governanceProfiles[record.id];
  const style = effectiveProfile(record);
  if (policy === undefined || style === null) return;
  const next: GovernanceProfile = { ...policy, style };
  const history = state.governanceHistory[record.id] ?? [policy];
  state.governanceProfiles = { ...state.governanceProfiles, [record.id]: next };
  state.governanceHistory = { ...state.governanceHistory, [record.id]: [...history, next] };
}

/** Move sample evidence with the tone it describes. */
function moveEvidence(state: PersistedState, from: string, to: string): void {
  const evidence = state.semanticSampleEvidence[from];
  if (evidence === undefined || from === to) return;
  const rest: Record<string, SemanticSampleEvidence> = { ...state.semanticSampleEvidence };
  delete rest[from];
  state.semanticSampleEvidence = { ...rest, [to]: { ...evidence, id: to } };
}

/** v17 -> v18. */
export function joinSavedProfiles(before: TwoStoreState): PersistedState {
  const { semanticProfileRecords, activeSemanticProfileId, ...state } = before;
  const records: Record<string, ProfileRecord> = {};
  Object.values(state.profileRecords).forEach((record) => {
    records[record.id] = orKeep(() => onlyHalf(record, "deterministic"), record);
  });

  const toneInUse =
    activeSemanticProfileId === null ? undefined : semanticProfileRecords[activeSemanticProfileId];
  // Reviews used the first Style profile when none was chosen.
  const styleInUse =
    (state.activeProfileId === null ? undefined : records[state.activeProfileId]) ??
    Object.values(records)[0];

  let joinedTone: string | null = null;
  if (toneInUse !== undefined && styleInUse !== undefined) {
    state.activeProfileId = styleInUse.id;
    const joined = orKeep<ProfileRecord | null>(() => joinRecords(styleInUse, toneInUse), null);
    if (joined !== null) {
      records[styleInUse.id] = joined;
      joinedTone = toneInUse.id;
      refreshPolicy(state, joined);
      moveEvidence(state, toneInUse.id, styleInUse.id);
    }
  } else if (toneInUse !== undefined) {
    state.activeProfileId = toneInUse.id;
  }

  Object.values(semanticProfileRecords).forEach((record) => {
    if (record.id === joinedTone) return;
    const id = records[record.id] === undefined ? record.id : newProfileId();
    records[id] = orKeep(() => onlyHalf(record, "semantic", id), { ...record, id });
    moveEvidence(state, record.id, id);
  });
  return { ...state, profileRecords: records };
}
