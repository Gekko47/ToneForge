// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createEmptyProfile } from "../../../../src/core/domain/index";
import { createRecord, newProfileId, updateDraft } from "../../../../src/core/domain/ProfileRecord";
import {
  CURRENT_STATE_VERSION,
  createProfileRecord,
  loadProfileRecord,
  loadState,
  removeProfile,
  saveProfileRecord,
  setActiveProfile,
  saveState,
} from "../../../../src/core/state/index";

const NOW = "2026-01-01T00:00:00.000Z";

function record(name: string) {
  return createRecord(newProfileId(), name, NOW, createEmptyProfile(name, 1));
}

function draftOf(rec: ReturnType<typeof record>) {
  const draft = rec.draft;
  if (!draft) throw new Error("expected the record to have a draft");
  return draft;
}

describe("persistence", () => {
  let originalOffice: unknown;

  beforeEach(() => {
    originalOffice = (globalThis as { Office?: unknown }).Office;
    (globalThis as { Office?: unknown }).Office = undefined;
    window.localStorage.clear();
  });

  afterEach(() => {
    (globalThis as { Office?: unknown }).Office = originalOffice;
    window.localStorage.clear();
  });

  it("reads and writes through jsdom window storage", () => {
    const getItem = vi.spyOn(Storage.prototype, "getItem");
    const setItem = vi.spyOn(Storage.prototype, "setItem");

    saveState({
      version: 7,
      profileRecords: {},
      ignoredFindings: [],
      reviewedFindings: [],
      deterministicReviewSession: null,
      semanticSampleEvidence: {},
      semanticReviewOutcomes: [],
      activeProfileId: null,
      settings: {
        llmProvider: "mock",
        openAiCredentialMode: "broker",
        autoScan: true,
        consistencyReviewConsent: false,
        semanticOptIn: false,
        toneReviewConsent: false,
        earlierReviewConsent: false,
        aiConsentRecord: {},
        decisionFallbackPolicy: "unresolved",
      },
      governanceProfiles: {},
      governanceHistory: {},
      activeGovernanceProfileId: null,
    });

    expect(loadState().settings.consistencyReviewConsent).toBe(false);
    expect(getItem).toHaveBeenCalled();
    expect(setItem).toHaveBeenCalled();
  });

  it("round-trips a record with its initial governance profile and history", () => {
    const rec = record("Saved");
    saveProfileRecord(rec);
    const state = loadState();
    expect(Object.keys(state.profileRecords)).toEqual([rec.id]);
    expect(state.profileRecords[rec.id]?.name).toBe("Saved");
    expect(state.profileRecords[rec.id]?.revisions).toHaveLength(1);
    expect(state.governanceProfiles[rec.id]?.id).toBe(rec.id);
    expect(state.governanceProfiles[rec.id]?.style).toEqual(draftOf(rec));
    expect(state.governanceHistory[rec.id]).toEqual([state.governanceProfiles[rec.id]]);
  });

  it("saves in place rather than duplicating, and keeps one copy of a policy version", () => {
    const rec = record("Dup");
    saveProfileRecord(rec);
    const updated = updateDraft(rec, { ...draftOf(rec), name: "Dup Updated" }, NOW);
    saveProfileRecord(updated.record);
    const state = loadState();
    expect(Object.keys(state.profileRecords)).toHaveLength(1);
    expect(state.profileRecords[rec.id]?.draft?.name).toBe("Dup Updated");
    expect(state.profileRecords[rec.id]?.revisions).toHaveLength(2);
    // A change of style is not a new version of the protection.
    expect(state.governanceHistory[rec.id]).toEqual([state.governanceProfiles[rec.id]]);
  });

  it("removes a record, its governance profile, and its history", () => {
    const rec = record("ToRemove");
    saveProfileRecord(rec);
    saveProfileRecord(updateDraft(rec, { ...draftOf(rec), name: "ToRemove Updated" }, NOW).record);
    removeProfile(rec.id);
    const state = loadState();
    expect(state.profileRecords[rec.id]).toBeUndefined();
    expect(state.governanceProfiles[rec.id]).toBeUndefined();
    expect(state.governanceHistory[rec.id]).toBeUndefined();
  });

  it("clears the active id when the active record is removed", () => {
    const rec = record("Active");
    saveProfileRecord(rec);
    setActiveProfile(rec.id);
    removeProfile(rec.id);
    expect(loadState().activeProfileId).toBeNull();
  });

  it("sets and clears the active profile id", () => {
    const rec = record("Active");
    saveProfileRecord(rec);
    setActiveProfile(rec.id);
    expect(loadState().activeProfileId).toBe(rec.id);
    setActiveProfile(null);
    expect(loadState().activeProfileId).toBeNull();
  });

  it("records each saved draft as a new revision", () => {
    const rec = record("Revisioned");
    saveProfileRecord(rec);
    const updated = updateDraft(rec, { ...draftOf(rec), name: "Revisioned Again" }, NOW);
    saveProfileRecord(updated.record);
    const state = loadState();
    expect(updated.revision.revision).toBe(2);
    expect(state.profileRecords[rec.id]?.draft?.revision).toBe(2);
    expect(state.profileRecords[rec.id]?.revisions.map((r) => r.revision)).toEqual([1, 2]);
  });

  it("creates and persists a new record on demand", () => {
    const created = createProfileRecord("Learned", NOW, createEmptyProfile("Learned", 1));
    expect(loadProfileRecord(created.id)?.name).toBe("Learned");
    expect(loadProfileRecord("00000000-0000-4000-8000-000000000000")).toBeNull();
  });

  it("round-trips decisionFallbackPolicy through localStorage", () => {
    const state = loadState();
    saveState({
      ...state,
      settings: { ...state.settings, decisionFallbackPolicy: "general_model" },
    });

    const reloaded = loadState();
    expect(reloaded.settings.decisionFallbackPolicy).toBe("general_model");
  });

  it("falls back to unresolved for an invalid stored decisionFallbackPolicy", () => {
    window.localStorage.setItem(
      "ToneForge.State.v18",
      JSON.stringify({
        version: CURRENT_STATE_VERSION,
        profileRecords: {},
        settings: { decisionFallbackPolicy: "not-a-policy" },
      }),
    );

    expect(loadState().settings.decisionFallbackPolicy).toBe("unresolved");
  });

  it("does not throw on a corrupt V1 semantic block around a valid profile", () => {
    const valid = record("Untouched");
    const corrupt = record("Corrupt semantic");
    saveProfileRecord(valid);
    saveProfileRecord(corrupt);

    const key = "ToneForge.State.v18";
    const raw = JSON.parse(window.localStorage.getItem(key) ?? "{}") as {
      profileRecords: Record<string, { draft: { semantic: unknown } }>;
    };
    const corruptRecord = raw.profileRecords[corrupt.id];
    if (!corruptRecord) throw new Error("expected the saved record");
    corruptRecord.draft.semantic = { tone: "formal", formality: "not-a-number" };
    window.localStorage.setItem(key, JSON.stringify(raw));

    const loaded = loadState();
    expect(loaded.profileRecords[valid.id]?.draft?.name).toBe("Untouched");
    expect(loaded.profileRecords[corrupt.id]?.draft?.semantic.formality.score).toBe(50);
  });

  it("defaults an omitted state version to the current version on save", () => {
    const state = loadState();
    const { version: _version, ...withoutVersion } = state;
    saveState(withoutVersion as unknown as Parameters<typeof saveState>[0]);

    const raw = JSON.parse(window.localStorage.getItem("ToneForge.State.v18") ?? "{}") as {
      version?: number;
    };
    expect(raw.version).toBe(CURRENT_STATE_VERSION);
    expect(CURRENT_STATE_VERSION).toBe(18);
  });
});
