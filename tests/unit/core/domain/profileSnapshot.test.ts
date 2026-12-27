import { describe, expect, it } from "vitest";
import { createEmptyProfile, type StyleProfile } from "../../../../src/core/domain/StyleProfile";
import {
  activatePublished,
  createRecord,
  effectiveProfile,
  findRevision,
  materialiseProfile,
  newProfileId,
  publishDraft,
  recallRevisionAsDraft,
  restoreAsDraft,
  updateDraft,
} from "../../../../src/core/domain/ProfileRecord";
import {
  ProfileRecordSchema,
  ProfileRecordV16Schema,
  convertProfileRecordToV17,
} from "../../../../src/core/domain/profileRecordSchema";
import {
  createProfileSnapshotRef,
  materialiseSnapshotProfile,
  profileContentHash,
} from "../../../../src/core/domain/profileSnapshot";

const NOW = "2026-01-01T00:00:00.000Z";

function profileWith(name: string, revision = 1): StyleProfile {
  const base = createEmptyProfile(name, revision);
  return {
    ...base,
    variants: {
      punctuation: { serialComma: "serial" },
      spelling: { exceptions: ["colour", "centre"], preferred: { our: "b" } },
    },
  };
}

describe("profile snapshot reference codec", () => {
  it("round-trips changed nested fields and arrays through a delta", () => {
    const base = profileWith("House", 1);
    const target: StyleProfile = {
      ...profileWith("House", 2),
      updatedAt: "2026-01-02T00:00:00.000Z",
      variants: {
        punctuation: { serialComma: "nonSerial" },
        spelling: {
          exceptions: ["colour", "centre", "theatre"],
          preferred: { our: "b", ise: "a" },
        },
      },
    };
    const ref = createProfileSnapshotRef(base, target);
    expect(ref.delta.length).toBeGreaterThan(0);
    expect(materialiseSnapshotProfile(base, ref)).toEqual(target);
    expect(createProfileSnapshotRef(base, base).delta).toEqual([]);
  });

  it("handles removed object keys and shortened arrays", () => {
    const base = profileWith("House", 1);
    const target: StyleProfile = {
      ...profileWith("House", 2),
      variants: { punctuation: { serialComma: "serial" } },
    };
    const ref = createProfileSnapshotRef(base, target);
    expect(materialiseSnapshotProfile(base, ref)).toEqual(target);
    expect(materialiseSnapshotProfile(base, createProfileSnapshotRef(base, target))).toEqual(
      target,
    );
  });

  it("rejects a base hash mismatch and tampered content hash", () => {
    const base = profileWith("House", 1);
    const target = profileWith("House", 2);
    const ref = createProfileSnapshotRef(base, target);
    expect(() => materialiseSnapshotProfile(profileWith("Other", 1), ref)).toThrow(
      /base does not match/,
    );
    expect(() => materialiseSnapshotProfile(base, { ...ref, profileHash: "tampered" })).toThrow(
      /content hash/,
    );
    expect(profileContentHash(base)).toBe(profileContentHash({ ...base }));
  });
});

describe("ProfileRecord v17 snapshot refs", () => {
  it("publish, activate, restore and recall materialise their snapshots", () => {
    const id = newProfileId();
    const baseProfile = profileWith("House", 1);
    let record = createRecord(id, "House", NOW, baseProfile);
    expect(record.baseProfile?.name).toBe("House");
    expect(record.baseProfile?.variants).toEqual(baseProfile.variants);
    record = updateDraft(record, { ...profileWith("House", 2), name: "House v2" }, NOW).record;
    record = publishDraft(record, NOW).record;
    const firstPublished = record.published[0]!.revision;
    record = updateDraft(record, { ...profileWith("House", 3), name: "House v3" }, NOW).record;

    const active = effectiveProfile(record);
    expect(active?.revision).toBe(firstPublished);
    const activated = activatePublished(record, firstPublished, NOW);
    expect(activated.revision.profile.name).toBe("House v2");
    expect(effectiveProfile(activated.record)?.revision).toBe(firstPublished);

    const restored = restoreAsDraft(record, firstPublished, NOW);
    expect(restored.record.draft?.name).toBe("House v2");
    expect(restored.revision.profile.name).toBe("House v2");

    const recalled = recallRevisionAsDraft(restored.record, 1, NOW);
    expect(recalled.record.draft?.name).toBe("House");
    expect(findRevision(recalled.record, 1)?.profile.name).toBe("House");
  });

  it("retains compact refs while keeping revision numbers and retention cap", () => {
    let record = createRecord(newProfileId(), "House", NOW, profileWith("House", 1));
    Array.from({ length: 25 }, (_unused, index) => index).forEach((index) => {
      const draft = record.draft;
      if (!draft) throw new Error("expected a draft");
      record = updateDraft(record, { ...draft, name: `House ${index}` }, NOW).record;
    });
    expect(record.revisions).toHaveLength(20);
    expect(record.revisions[0]?.profile).not.toHaveProperty("variants");
    expect(record.revisions.every((entry) => "baseHash" in entry.profile)).toBe(true);
    const latest = record.revisions[record.revisions.length - 1]!;
    expect(materialiseProfile(record, latest.profile).name).toBe(record.draft?.name);
  });

  it("keeps the v16 schema separate and converts whole snapshots to refs", () => {
    const id = newProfileId();
    const first = profileWith("House", 1);
    const second = { ...profileWith("House", 2), name: "House published" };
    const legacy = {
      id,
      name: "House",
      kind: "deterministic",
      draft: second,
      published: [{ revision: 1, at: NOW, profile: second }],
      revisions: [
        { revision: 1, at: NOW, action: "created", detail: "Profile created.", profile: first },
        {
          revision: 2,
          at: NOW,
          action: "draft-updated",
          detail: "Draft saved.",
          profile: second,
        },
      ],
      activePublishedRevision: 1,
      nextRevision: 3,
      createdAt: NOW,
      updatedAt: NOW,
    };

    expect(ProfileRecordV16Schema.safeParse(legacy).success).toBe(true);
    expect(ProfileRecordSchema.safeParse(legacy).success).toBe(false);

    const converted = convertProfileRecordToV17(ProfileRecordV16Schema.parse(legacy));
    expect(ProfileRecordSchema.safeParse(converted).success).toBe(true);
    expect(ProfileRecordV16Schema.safeParse(converted).success).toBe(false);
    expect(materialiseProfile(converted, converted.published[0]!.profile).name).toBe(
      "House published",
    );
    expect(materialiseProfile(converted, converted.revisions[0]!.profile)).toEqual(first);
    expect(converted.draft).toEqual(second);
  });
});
