// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { createEmptyProfile, type StyleProfile } from "../../../../src/core/domain/StyleProfile";
import {
  createRecord,
  materialiseProfile,
  newProfileId,
} from "../../../../src/core/domain/ProfileRecord";
import { ProfileRecordSchema } from "../../../../src/core/domain/profileRecordSchema";
import { CURRENT_STATE_VERSION, migrate } from "../../../../src/core/state/migration";
import { loadState } from "../../../../src/core/state/persistence";

const NOW = "2026-01-01T00:00:00.000Z";

function richProfile(name: string, revision = 1): StyleProfile {
  return {
    ...createEmptyProfile(name, revision),
    variants: {
      punctuation: { serialComma: "serial" },
      spelling: { exceptions: ["colour", "centre"], preferred: { our: "b" } },
    },
  };
}

function wholeRecord(id: string, kind: "deterministic" | "semantic" = "deterministic") {
  const first = { ...richProfile("House", 1), id };
  const approved = { ...first, name: "House approved" };
  const edited = { ...first, name: "House edited", revision: 2 };
  return {
    id,
    name: "House",
    kind,
    draft: edited,
    published: [{ revision: 1, at: NOW, profile: approved }],
    revisions: [
      { revision: 1, at: NOW, action: "created", detail: "Profile created.", profile: first },
      { revision: 2, at: NOW, action: "draft-updated", detail: "Draft saved.", profile: edited },
    ],
    activePublishedRevision: null,
    nextRevision: 3,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function v16State(recordId: string, record: unknown) {
  return {
    version: 16,
    profileRecords: { [recordId]: record },
    activeProfileId: recordId,
    semanticProfileRecords: {},
    activeSemanticProfileId: null,
    ignoredFindings: [],
    reviewedFindings: [],
    deterministicReviewSession: null,
    semanticSampleEvidence: {},
    semanticReviewOutcomes: [],
    governanceProfiles: {},
    governanceHistory: {},
    activeGovernanceProfileId: null,
    settings: {
      llmProvider: "openai",
      semanticOptIn: true,
      consistencyReviewConsent: true,
      toneReviewConsent: true,
      autoScan: false,
    },
  };
}

function expectRecordContent(
  record: NonNullable<ReturnType<typeof migrate>["profileRecords"][string]>,
) {
  expect(record.published).toHaveLength(1);
  expect(materialiseProfile(record, record.published[0]!.profile).name).toBe("House approved");
  expect(
    materialiseProfile(record, record.published[0]!.profile).variants?.spelling?.exceptions,
  ).toEqual(["colour", "centre"]);
  expect(record.revisions).toHaveLength(2);
  expect(materialiseProfile(record, record.revisions[0]!.profile).name).toBe("House");
  expect(materialiseProfile(record, record.revisions[1]!.profile).name).toBe("House edited");
  expect(record.draft?.name).toBe("House edited");
  expect(record.draft?.variants?.punctuation?.serialComma).toBe("serial");
  expect(record.baseProfile).not.toBeNull();
  expect(ProfileRecordSchema.safeParse(record).success).toBe(true);
}

afterEach(() => {
  window.localStorage.clear();
});

describe("state v17 profile snapshot migration", () => {
  it("migrates v16 whole-snapshot records to refs and preserves every snapshot", () => {
    const id = newProfileId();
    const result = migrate(v16State(id, wholeRecord(id)));
    expect(result.version).toBe(CURRENT_STATE_VERSION);
    expect(CURRENT_STATE_VERSION).toBe(18);
    const record = result.profileRecords[id];
    if (!record) throw new Error("expected the migrated record");
    expectRecordContent(record);
    expect(record.revisions[0]!.profile).not.toHaveProperty("variants");
    expect(result.activeProfileId).toBe(id);
  });

  it("preserves v16 record content through the v15 to current path", () => {
    const id = newProfileId();
    const v15 = { ...v16State(id, wholeRecord(id)), version: 15 };
    const result = migrate(v15);
    expect(result.version).toBe(18);
    const record = result.profileRecords[id];
    if (!record) throw new Error("expected the migrated record");
    expectRecordContent(record);
    expect(result.settings.toneReviewConsent).toBe(false);
    expect(result.settings.aiConsentRecord).toEqual({});
    expect(result.settings.semanticOptIn).toBe(true);
  });

  it("preserves v13 semantic whole-snapshot records through v17", () => {
    const id = newProfileId();
    const result = migrate({
      ...v16State(id, wholeRecord(id, "semantic")),
      version: 13,
      profileRecords: {},
      semanticProfileRecords: { [id]: wholeRecord(id, "semantic") },
    });
    expect(result.version).toBe(18);
    const record = result.profileRecords[id];
    if (!record) throw new Error("expected the migrated semantic record");
    expect(record.kind).toBe("semantic");
    expectRecordContent(record);
  });

  it("converts legacy v0-v6 profile trails into v17 records", () => {
    const profile = richProfile("Legacy", 1);
    const edited = { ...profile, name: "Legacy edited", revision: 2 };
    const approved = { ...profile, name: "Legacy approved" };
    const result = migrate({
      version: 6,
      profiles: [profile],
      profileHistory: { [profile.id]: [profile, edited] },
      profileLifecycles: { [profile.id]: { published: [approved], activePublishedId: profile.id } },
      activeProfileId: profile.id,
      settings: {},
    });
    expect(result.version).toBe(18);
    const record = result.profileRecords[profile.id];
    if (!record) throw new Error("expected the migrated legacy record");
    expect(materialiseProfile(record, record.published[0]!.profile).name).toBe("Legacy approved");
    expect(materialiseProfile(record, record.revisions[0]!.profile).name).toBe("Legacy");
    expect(materialiseProfile(record, record.revisions[1]!.profile).name).toBe("Legacy edited");
    expect(record.draft?.name).toBe("Legacy edited");
    expect(record.draft?.variants?.spelling?.preferred).toEqual({ our: "b" });
    expect(record.revisions[0]!.profile).not.toHaveProperty("variants");
  });

  it("is idempotent on a stored payload", () => {
    const id = newProfileId();
    const once = migrate(v16State(id, wholeRecord(id)));
    const twice = migrate(JSON.parse(JSON.stringify(once)));
    expect(twice).toEqual(once);
  });

  it("loads a v16 legacy storage payload into the current version and purges the old key", () => {
    (globalThis as { Office?: unknown }).Office = undefined;
    window.localStorage.clear();
    const id = newProfileId();
    window.localStorage.setItem(
      "ToneForge.State.v16",
      JSON.stringify(v16State(id, wholeRecord(id))),
    );

    const loaded = loadState();
    expect(loaded.version).toBe(18);
    const record = loaded.profileRecords[id];
    if (!record) throw new Error("expected the migrated record");
    expectRecordContent(record);
    expect(window.localStorage.getItem("ToneForge.State.v16")).toBeNull();
    const stored = JSON.parse(window.localStorage.getItem("ToneForge.State.v18") ?? "{}") as {
      version?: number;
      profileRecords?: Record<string, unknown>;
    };
    expect(stored.version).toBe(18);
    expect(stored.profileRecords?.[id]).toBeDefined();
    expect(loadState()).toEqual(loaded);
  });

  it("accepts an already-v17 record created by the domain transitions", () => {
    const id = newProfileId();
    const base = richProfile("House", 1);
    const record = createRecord(id, "House", NOW, base);
    const result = migrate({
      ...v16State(id, record),
      version: 17,
    });
    expect(result.version).toBe(18);
    expect(result.profileRecords[id]?.baseProfile?.name).toBe("House");
    expect(result.profileRecords[id]?.baseProfile?.variants).toEqual(base.variants);
    expect(result.profileRecords[id]?.revisions[0]?.profile).toHaveProperty("baseHash");
  });
});
