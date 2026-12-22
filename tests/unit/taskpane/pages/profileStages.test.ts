import { describe, expect, it } from "vitest";
import { createEmptyProfile, type StyleProfile } from "../../../../src/core/domain/StyleProfile";
import { createProfileSnapshotRef } from "../../../../src/core/domain/profileSnapshot";
import { ProfileRecordSchema, type ProfileRecord } from "../../../../src/core/domain/ProfileRecord";
import {
  PROFILE_STAGE_LABELS,
  profileStageIndex,
  profileStages,
} from "../../../../src/taskpane/pages/profileStages";

const NOW = "2026-10-20T09:00:00.000Z";

function profile(revision: number): StyleProfile {
  return createEmptyProfile("House", revision);
}

const BASE = profile(1);

function record(overrides: Partial<ProfileRecord> = {}): ProfileRecord {
  return ProfileRecordSchema.parse({
    id: "3f1e6c1c-3f0a-4b0e-9c1e-000000000001",
    name: "House",
    draft: null,
    baseProfile: BASE,
    published: [],
    revisions: [],
    activePublishedRevision: null,
    nextRevision: 1,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  });
}

function published(revision: number) {
  return { revision, at: NOW, profile: createProfileSnapshotRef(BASE, profile(revision)) };
}

/** The label each stage reports as current, or null when none is. */
function currentLabel(...args: Parameters<typeof profileStages>): string | null {
  return profileStages(...args).find((stage) => stage.state === "current")?.label ?? null;
}

describe("profileStages", () => {
  it("puts a record with no draft at Create", () => {
    expect(currentLabel(null)).toBe("Create");
    expect(currentLabel(record())).toBe("Create");
  });

  it("puts a first draft at Draft, because there is nothing to compare it with", () => {
    expect(currentLabel(record({ draft: profile(1) }))).toBe("Draft");
  });

  it("puts a draft newer than the latest published revision at Review", () => {
    expect(
      currentLabel(record({ draft: profile(5), published: [published(2), published(4)] })),
    ).toBe("Review");
  });

  it("puts a draft that is the published revision at Publish", () => {
    expect(currentLabel(record({ draft: profile(4), published: [published(4)] }))).toBe("Publish");
  });

  it("marks every earlier stage done and every later stage upcoming", () => {
    const stages = profileStages(
      record({ draft: profile(5), published: [published(4)], activePublishedRevision: 4 }),
    );
    expect(stages.map((stage) => stage.state)).toEqual(["done", "done", "current", "upcoming"]);
  });

  it("always names exactly one current stage", () => {
    const records: (ProfileRecord | null)[] = [
      null,
      record(),
      record({ draft: profile(1) }),
      record({ draft: profile(5), published: [published(4)] }),
      record({ draft: profile(4), published: [published(4)] }),
    ];
    records.forEach((candidate) => {
      const current = profileStages(candidate).filter((stage) => stage.state === "current");
      expect(current).toHaveLength(1);
    });
  });

  it("never calls a profile stage blocked", () => {
    // A stage is where the work is, not a gate that refuses. Marking one blocked
    // would tell the user they are stuck when the next stage's own action is the fix.
    const stages = profileStages(record({ draft: profile(1) }));
    expect(stages.some((stage) => stage.state === "blocked")).toBe(false);
  });

  it("renders the same four labels in the same order, whatever the record", () => {
    [
      null,
      record({ draft: profile(1) }),
      record({ draft: profile(4), published: [published(4)] }),
    ].forEach((candidate) => {
      expect(profileStages(candidate).map((stage) => stage.label)).toEqual([
        ...PROFILE_STAGE_LABELS,
      ]);
    });
  });

  it("is monotone: a stage never advances past a stage the record has not reached", () => {
    // A draft with nothing published is Draft (1) at every revision number;
    // publishing it must not report Review (2) with no baseline to review against.
    [1, 2, 3, 4, 5].forEach((revision) => {
      expect(profileStageIndex(record({ draft: profile(revision) }))).toBe(1);
    });
    expect(
      profileStageIndex(record({ draft: profile(6), published: [published(5)] })),
    ).toBeGreaterThan(1);
  });
});
