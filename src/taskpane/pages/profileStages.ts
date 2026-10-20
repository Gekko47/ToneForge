/**
 * Where one profile record stands in its own life.
 *
 * Both style pages — Deterministic Style and Semantic Style — present the same
 * four stages, and this is the only place that decides which one is current. A
 * second derivation on the second page is how the two pages would end up telling
 * a user different things about the same record.
 *
 * Pure: a record in, stages out. No React, no store, so every rule below is
 * pinned by a test that needs no host.
 *
 * **What the stages mean, and why "review" is derived rather than tracked.**
 * There is no persisted "is reviewing" flag, and inventing one would add a
 * second source of truth for a fact the record already carries. The record knows
 * three things: whether a draft exists, whether anything has been published, and
 * the relative revision numbers. Those are enough to say truthfully where the
 * work is:
 *
 * - No draft yet → **Create**.
 * - A draft and nothing published → **Draft**; there is no baseline to compare
 *   against, so "review" would be a claim about a comparison that cannot happen.
 * - A draft newer than the latest published revision → **Review**; there is a
 *   baseline, and the draft differs from it.
 * - The draft is the published revision → **Publish**; the work is published and
 *   that is where it stands.
 */

import type { ProfileRecord } from "../../core/domain/ProfileRecord";
import type { Stage } from "../components/common/StatePill";

/** The four stages, in the order both pages render them. */
export const PROFILE_STAGE_LABELS = ["Create", "Draft", "Review", "Publish"] as const;

/** The stage ids, matching `PROFILE_STAGE_LABELS` by index. */
const STAGE_IDS = ["create", "draft", "review", "publish"] as const;

/**
 * The index of the current stage: 0 for Create, 1 Draft, 2 Review, 3 Publish.
 *
 * Monotone by construction — the branch order is the stage order, so a record
 * can never report Review without having a draft.
 */
export function profileStageIndex(record: ProfileRecord | null): number {
  if (record === null || record.draft === null) return 0;
  if (record.published.length === 0) return 1;
  const latestPublished = Math.max(...record.published.map((version) => version.revision));
  return record.draft.revision > latestPublished ? 2 : 3;
}

/**
 * The four stages, with exactly one `current`.
 *
 * Every stage before the current one is `done` and every stage after it is
 * `upcoming`, so the rail's markers and its spoken sentence can never disagree:
 * both read the same index. `blocked` is never produced here — a profile stage
 * is not a gate that refuses, and marking one blocked would say the user is
 * stuck when the fix is simply the next stage's own action.
 */
export function profileStages(record: ProfileRecord | null): Stage[] {
  const current = profileStageIndex(record);
  return PROFILE_STAGE_LABELS.map((label, index) => ({
    id: STAGE_IDS[index] ?? label.toLowerCase(),
    label,
    state: index < current ? "done" : index === current ? "current" : "upcoming",
  }));
}
