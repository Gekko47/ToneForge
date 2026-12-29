// @vitest-environment jsdom
/**
 * State v17 -> v18: the saved Style and Tone profiles become one store.
 *
 * Whole v17 payloads, because what matters is that nothing the user saved goes
 * missing and that reviews judge against the same settings as the day before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGovernanceProfile } from "../../../../src/core/domain/GovernanceProfile";
import {
  createRecord,
  discardDraft,
  effectiveProfile,
  materialiseProfile,
  publishDraft,
  updateDraft,
  type ProfileRecord,
} from "../../../../src/core/domain/ProfileRecord";
import { createEmptyProfile, type StyleProfile } from "../../../../src/core/domain/StyleProfile";
import { migrate } from "../../../../src/core/state/migration";
import { loadState, saveState } from "../../../../src/core/state/persistence";
import { selectActiveProfile } from "../../../../src/core/state/profileSelectors";

const STYLE_ID = "11111111-1111-4111-8111-111111111111";
const TONE_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_STYLE_ID = "33333333-3333-4333-8333-333333333333";
const OTHER_TONE_ID = "44444444-4444-4444-8444-444444444444";
const at = (day: number): string => `2026-03-${String(day).padStart(2, "0")}T00:00:00.000Z`;

const dash = (profile: StyleProfile, emDash: "em" | "hyphen"): StyleProfile => ({
  ...profile,
  typography: { ...profile.typography, emDash },
});
const notes = (profile: StyleProfile, note: string): StyleProfile => ({
  ...profile,
  semantic: { ...profile.semantic, notes: [note] },
});

function styleRecord(id = STYLE_ID, name = "House", day = 1): ProfileRecord {
  return createRecord(id, name, at(day), dash(createEmptyProfile(name), "em"));
}
function toneRecord(id = TONE_ID, name = "Forensic", day = 2): ProfileRecord {
  const seed = notes(createEmptyProfile(name, 1, "semantic"), "First");
  return createRecord(id, name, at(day), seed, "semantic");
}
const byId = (records: ProfileRecord[]) => Object.fromEntries(records.map((r) => [r.id, r]));

function v17(
  styles: ProfileRecord[],
  tones: ProfileRecord[],
  active: { style?: string | null; tone?: string | null } = {},
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  const policies = Object.fromEntries(
    styles.map((record) => {
      const style = effectiveProfile(record) ?? createEmptyProfile(record.name);
      const policy = { ...createGovernanceProfile(style), id: record.id, version: 4 };
      return [
        record.id,
        { ...policy, protection: { ...policy.protection, protectFootnotes: true } },
      ];
    }),
  );
  return JSON.parse(
    JSON.stringify({
      version: 17,
      profileRecords: byId(styles),
      activeProfileId: active.style ?? null,
      semanticProfileRecords: byId(tones),
      activeSemanticProfileId: active.tone ?? null,
      governanceProfiles: policies,
      governanceHistory: Object.fromEntries(
        Object.entries(policies).map(([id, policy]) => [id, [policy]]),
      ),
      activeGovernanceProfileId: null,
      ignoredFindings: [],
      reviewedFindings: [],
      deterministicReviewSession: null,
      semanticSampleEvidence: {},
      semanticReviewOutcomes: [],
      settings: { semanticOptIn: true, toneReviewConsent: false, autoScan: false },
      ...extra,
    }),
  ) as Record<string, unknown>;
}

const both = { style: STYLE_ID, tone: TONE_ID };
const snapshots = (record: ProfileRecord) =>
  record.revisions.map((entry) => materialiseProfile(record, entry.profile));

describe("joining the saved profiles", () => {
  it("makes the pair in use one profile that judges exactly as the two did", () => {
    const state = migrate(v17([styleRecord()], [toneRecord()], both));

    expect(Object.keys(state.profileRecords)).toEqual([STYLE_ID]);
    expect(state.activeProfileId).toBe(STYLE_ID);
    expect(state).not.toHaveProperty("semanticProfileRecords");
    expect(state).not.toHaveProperty("activeSemanticProfileId");
    const style = selectActiveProfile(state);
    const tone = selectActiveProfile(state, "semantic");
    expect(style).toEqual(tone);
    expect(style?.name).toBe("House");
    expect(style?.typography.emDash).toBe("em");
    expect(tone?.semantic.notes).toEqual(["First"]);
  });

  it("keeps every change of both, in date order, and says what the tone was called", () => {
    let style = styleRecord();
    style = updateDraft(style, dash(style.draft!, "hyphen"), at(3)).record;
    let tone = toneRecord();
    tone = updateDraft(tone, notes(tone.draft!, "Second"), at(4)).record;
    const record = migrate(v17([style], [tone], both)).profileRecords[STYLE_ID]!;

    expect(record.revisions.map((entry) => entry.detail)).toEqual([
      "Style: Profile created.",
      "Tone: Profile created.",
      "Style: Draft saved.",
      "Tone: Draft saved.",
      "Style and tone joined. The tone profile was “Forensic”.",
    ]);
    expect(
      snapshots(record).map((profile) => [profile.typography.emDash, profile.semantic.notes[0]]),
    ).toEqual([
      ["em", undefined],
      ["em", "First"],
      ["hyphen", "First"],
      ["hyphen", "Second"],
      ["hyphen", "Second"],
    ]);
    expect(snapshots(record)[0]?.kind).toBe("deterministic");
    const numbers = record.revisions.map((entry) => entry.revision);
    expect(new Set(numbers).size).toBe(numbers.length);
    // An approval that cites an old number can never match new content.
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(style.nextRevision);
    expect(record.nextRevision).toBe(Math.max(...numbers) + 1);
  });

  it("keeps published versions, and leaves changes not in use as the draft", () => {
    let style = publishDraft(styleRecord(), at(3)).record;
    style = updateDraft(style, dash(style.draft!, "hyphen"), at(6)).record;
    const tone = publishDraft(toneRecord(), at(5)).record;
    const state = migrate(v17([style], [tone], both));
    const record = state.profileRecords[STYLE_ID]!;

    // One from each, and the joined version that is now in use.
    expect(record.published).toHaveLength(3);
    const inUse = effectiveProfile(record);
    expect(inUse?.typography.emDash).toBe("em");
    expect(inUse?.semantic.notes).toEqual(["First"]);
    expect(record.draft?.typography.emDash).toBe("hyphen");
    expect(record.draft?.semantic.notes).toEqual(["First"]);
    expect(record.draft!.revision).toBeGreaterThan(record.activePublishedRevision!);
  });

  it("shows nothing unpublished when nothing was", () => {
    const style = publishDraft(styleRecord(), at(3)).record;
    const tone = publishDraft(toneRecord(), at(4)).record;
    const record = migrate(v17([style], [tone], both)).profileRecords[STYLE_ID]!;
    expect(record.draft?.revision).toBe(record.activePublishedRevision);
  });

  it("keeps a discarded draft discarded", () => {
    const drop = (record: ProfileRecord) => discardDraft(record, at(5)).record;
    const style = drop(publishDraft(styleRecord(), at(3)).record);
    const tone = drop(publishDraft(toneRecord(), at(4)).record);
    const record = migrate(v17([style], [tone], both)).profileRecords[STYLE_ID]!;
    expect(record.draft).toBeNull();
    expect(effectiveProfile(record)?.semantic.notes).toEqual(["First"]);
  });

  it("keeps a published version whose trail entry is missing", () => {
    // Records folded from v0-v6 state were stored like this.
    const style = publishDraft(styleRecord(), at(3)).record;
    const bare = { ...style, revisions: style.revisions.slice(0, 1) };
    const record = migrate(v17([bare], [toneRecord()], both)).profileRecords[STYLE_ID]!;
    expect(record.published).toHaveLength(2);
    expect(effectiveProfile(record)?.typography.emDash).toBe("em");
  });

  it("gives every other profile its own place, with the other half not set", () => {
    const state = migrate(
      v17(
        [styleRecord(), styleRecord(OTHER_STYLE_ID, "Letters")],
        [toneRecord(), toneRecord(OTHER_TONE_ID, "Friendly")],
        both,
      ),
    );
    expect(Object.values(state.profileRecords).map((record) => record.name)).toEqual([
      "House",
      "Letters",
      "Friendly",
    ]);
    const chosen = (id: string) => ({ ...state, activeProfileId: id });
    expect(selectActiveProfile(chosen(OTHER_STYLE_ID), "semantic")).toBeNull();
    expect(selectActiveProfile(chosen(OTHER_TONE_ID))).toBeNull();
    expect(selectActiveProfile(chosen(OTHER_TONE_ID), "semantic")?.semantic.notes).toEqual([
      "First",
    ]);
  });

  it("never judges a document by the default style of a tone-only profile", () => {
    const state = migrate(v17([], [toneRecord()], { tone: TONE_ID }));
    expect(state.activeProfileId).toBe(TONE_ID);
    expect(selectActiveProfile(state)).toBeNull();
    // No policy means everything stays protected; a default one would allow more.
    expect(state.governanceProfiles).toEqual({});
  });

  it("does not start using a tone profile that was not in use", () => {
    const state = migrate(v17([], [toneRecord()]));
    expect(state.activeProfileId).toBeNull();
    expect(selectActiveProfile(state, "semantic")).toBeNull();
    expect(state.profileRecords[TONE_ID]?.name).toBe("Forensic");
  });

  it("joins the style that reviews were falling back to when none was chosen", () => {
    const state = migrate(v17([styleRecord()], [toneRecord()], { tone: TONE_ID }));
    expect(state.activeProfileId).toBe(STYLE_ID);
    expect(selectActiveProfile(state)?.kind).toBe("combined");
  });

  it("marks old tone snapshots as tone, whatever label they were saved with", () => {
    const record = toneRecord();
    const mislabelled = createRecord(TONE_ID, record.name, at(2), createEmptyProfile("Forensic"));
    const state = migrate(v17([], [{ ...mislabelled, kind: "semantic" }], { tone: TONE_ID }));
    expect(selectActiveProfile(state)).toBeNull();
    expect(selectActiveProfile(state, "semantic")).not.toBeNull();
  });

  it("carries protection, its history, and the evidence for the tone", () => {
    const evidence = {
      source: "pasted_text",
      wordCount: 412,
      sentenceCount: 19,
      paragraphCount: 6,
      capturedAt: at(2),
      sampleHash: "a1b2",
    };
    const state = migrate(
      v17([styleRecord()], [toneRecord(), toneRecord(OTHER_TONE_ID)], both, {
        semanticSampleEvidence: {
          [TONE_ID]: { ...evidence, id: TONE_ID },
          [OTHER_TONE_ID]: { ...evidence, id: OTHER_TONE_ID },
        },
      }),
    );
    const policy = state.governanceProfiles[STYLE_ID]!;
    expect(policy.protection.protectFootnotes).toBe(true);
    expect(policy.version).toBe(4);
    expect(policy.style).toEqual(selectActiveProfile(state));
    expect(state.governanceHistory[STYLE_ID]).toHaveLength(2);
    expect(state.semanticSampleEvidence[STYLE_ID]?.wordCount).toBe(412);
    expect(Object.keys(state.semanticSampleEvidence).sort()).toEqual([STYLE_ID, OTHER_TONE_ID]);
  });

  it("changes no setting and no permission", () => {
    const settings = migrate(v17([styleRecord()], [toneRecord()], both)).settings;
    expect(settings).toMatchObject({
      semanticOptIn: true,
      toneReviewConsent: false,
      consistencyReviewConsent: false,
      autoScan: false,
    });
  });

  it("keeps both apart rather than losing one that cannot be read", () => {
    const tone = toneRecord();
    const broken = {
      ...tone,
      revisions: tone.revisions.map((entry) => ({
        ...entry,
        profile: { ...entry.profile, baseHash: "wrong" },
      })),
    };
    const state = migrate(v17([styleRecord()], [broken], both));
    expect(Object.keys(state.profileRecords)).toEqual([STYLE_ID, TONE_ID]);
    expect(selectActiveProfile(state)?.typography.emDash).toBe("em");
  });

  it("is stable once done", () => {
    const once = migrate(v17([styleRecord()], [toneRecord()], both));
    expect(migrate(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });

  it.each([11, 12, 13, 14, 15, 16])("joins what a v%i store held", (version) => {
    const state = migrate({ ...v17([styleRecord()], [toneRecord()], both), version });
    expect(state.version).toBe(18);
    expect(selectActiveProfile(state)?.kind).toBe("combined");
    expect(selectActiveProfile(state)?.semantic.notes).toEqual(["First"]);
  });
});

describe("the old copy", () => {
  const OLD = "ToneForge.State.v17";
  const NEW = "ToneForge.State.v18";
  const payload = () => JSON.stringify(v17([styleRecord()], [toneRecord()], both));
  let office: unknown;

  beforeEach(() => {
    office = (globalThis as { Office?: unknown }).Office;
    (globalThis as { Office?: unknown }).Office = undefined;
    window.localStorage.clear();
    window.localStorage.setItem(OLD, payload());
  });
  afterEach(() => {
    vi.restoreAllMocks();
    (globalThis as { Office?: unknown }).Office = office;
    window.localStorage.clear();
  });

  it("goes only after the new one has been read back", () => {
    const loaded = loadState();
    expect(selectActiveProfile(loaded)?.kind).toBe("combined");
    expect(window.localStorage.getItem(NEW)).not.toBeNull();
    expect(window.localStorage.getItem(OLD)).toBeNull();
    expect(loadState()).toEqual(loaded);
  });

  it("stays when the new one could not be stored", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(selectActiveProfile(loadState())?.name).toBe("House");
    expect(window.localStorage.getItem(OLD)).not.toBeNull();
  });

  it("stays when what was stored is not what was written", () => {
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
      real.call(this, key, value.slice(0, 40));
    });
    loadState();
    expect(window.localStorage.getItem(OLD)).not.toBeNull();
  });

  it("stays in Office storage when the save fails, and goes when it succeeds", () => {
    const stored = new Map<string, unknown>([[OLD, payload()]]);
    let status = "failed";
    (globalThis as { Office?: unknown }).Office = {
      roamingSettings: {
        get: (key: string) => stored.get(key),
        set: (key: string, value: unknown) => stored.set(key, value),
        remove: (key: string) => stored.delete(key),
        saveAsync: (done?: (result: unknown) => void) => done?.({ status }),
      },
    };
    const loaded = loadState();
    expect(stored.has(OLD)).toBe(true);
    status = "succeeded";
    saveState(loaded);
    expect(stored.has(OLD)).toBe(false);
    expect(loadState()).toEqual(loaded);
  });
});
