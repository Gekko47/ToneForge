import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createEmptyProfile } from "../../../../src/core/domain/index";
import { createRecord, newProfileId } from "../../../../src/core/domain/ProfileRecord";
import {
  clearPersistedCredentials,
  CURRENT_STATE_VERSION,
  loadState,
  saveProfileRecord,
  saveState,
} from "../../../../src/core/state/index";

const NOW = "2026-01-01T00:00:00.000Z";

describe("persistence with Office roamingSettings", () => {
  let officeRuntime:
    | {
        roamingSettings?: {
          get: (k: string) => unknown;
          set: (k: string, v: unknown) => void;
          remove: (k: string) => void;
          saveAsync: (cb?: (result: unknown) => void) => void;
        };
      }
    | undefined;

  beforeEach(() => {
    window.localStorage.clear();
    officeRuntime = {
      roamingSettings: {
        get: () => null,
        set: () => {},
        remove: () => {},
        saveAsync: (cb?: (result: unknown) => void) => {
          if (cb) cb(true);
        },
      },
    };
    (globalThis as unknown as { Office?: typeof officeRuntime }).Office = officeRuntime;
  });

  afterEach(() => {
    (globalThis as unknown as { Office?: typeof officeRuntime }).Office = undefined;
    window.localStorage.clear();
  });

  it("reads from roamingSettings when available", () => {
    const rec = createRecord(
      newProfileId(),
      "From Office",
      NOW,
      createEmptyProfile("From Office", 1),
    );
    saveProfileRecord(rec);
    const state = loadState();
    expect(state.profileRecords[rec.id]?.name).toBe("From Office");
    expect(state.profileRecords[rec.id]?.revisions).toHaveLength(1);
  });

  it("falls back to defaults on corrupted JSON", () => {
    if (!officeRuntime?.roamingSettings) throw new Error("setup");
    officeRuntime.roamingSettings.get = () => "{ not valid json";
    const state = loadState();
    expect(state.profileRecords).toEqual({});
    expect(state.activeProfileId).toBeNull();
    expect(state.settings.consistencyReviewConsent).toBe(false);
  });

  it("falls back to defaults on schema-incompatible payload", () => {
    if (!officeRuntime?.roamingSettings) throw new Error("setup");
    officeRuntime.roamingSettings.get = () =>
      JSON.stringify({ version: 7, profileRecords: "not-a-record-map" });
    const state = loadState();
    expect(state.profileRecords).toEqual({});
  });

  it("saveState persists through saveAsync", async () => {
    let persisted: unknown = null;
    if (!officeRuntime?.roamingSettings) throw new Error("setup");
    officeRuntime.roamingSettings.get = () => persisted as string;
    officeRuntime.roamingSettings.set = (_k: string, v: unknown) => {
      persisted = v;
    };
    officeRuntime.roamingSettings.saveAsync = (cb?: (result: unknown) => void) => {
      if (cb) cb(true);
    };

    saveState({
      version: CURRENT_STATE_VERSION,
      profileRecords: {},
      semanticProfileRecords: {},
      activeSemanticProfileId: null,
      ignoredFindings: [],
      reviewedFindings: [],
      deterministicReviewSession: null,
      semanticSampleEvidence: {},
      semanticReviewOutcomes: [],
      activeProfileId: null,
      governanceProfiles: {},
      governanceHistory: {},
      activeGovernanceProfileId: null,
      settings: {
        llmProvider: "mock",
        openAiCredentialMode: "broker" as const,
        autoScan: true,
        consistencyReviewConsent: false,
        semanticOptIn: false,
        toneReviewConsent: false,
        aiConsentRecord: {},
        decisionFallbackPolicy: "unresolved" as const,
      },
    });

    // Give the async save a tick to resolve.
    await new Promise((r) => setTimeout(r, 10));
    expect(typeof persisted).toBe("string");
    const parsed = JSON.parse(persisted as string) as { version: number };
    expect(parsed.version).toBe(CURRENT_STATE_VERSION);
  });

  it("migrates v0 state (no version field) up to the current version", () => {
    if (!officeRuntime?.roamingSettings) throw new Error("setup");
    // v0 persisted state had no `version` field. Migration upgrades the
    // version and preserves existing settings values over defaults.
    officeRuntime.roamingSettings.get = () =>
      JSON.stringify({
        profiles: [],
        semanticProfileRecords: {},
        activeSemanticProfileId: null,
        ignoredFindings: [],
        reviewedFindings: [],
        deterministicReviewSession: null,
        activeProfileId: null,
        settings: { telemetryDisabled: false },
      });
    const state = loadState();
    expect(state.version).toBe(CURRENT_STATE_VERSION);
    expect(state.profileRecords).toEqual({});
    expect(state.settings).not.toHaveProperty("telemetryDisabled");
  });

  it("fills missing settings with defaults during v0 migration", () => {
    if (!officeRuntime?.roamingSettings) throw new Error("setup");
    officeRuntime.roamingSettings.get = () =>
      JSON.stringify({
        profiles: [],
        semanticProfileRecords: {},
        activeSemanticProfileId: null,
        ignoredFindings: [],
        reviewedFindings: [],
        deterministicReviewSession: null,
        activeProfileId: null,
        settings: {},
      });
    const state = loadState();
    expect(state.version).toBe(CURRENT_STATE_VERSION);
    expect(state.settings.semanticOptIn).toBe(false);
  });

  it("preserves v1 state by upgrading it to the current version", () => {
    if (!officeRuntime?.roamingSettings) throw new Error("setup");
    officeRuntime.roamingSettings.get = () =>
      JSON.stringify({
        version: 1,
        profiles: [],
        semanticProfileRecords: {},
        activeSemanticProfileId: null,
        ignoredFindings: [],
        reviewedFindings: [],
        deterministicReviewSession: null,
        activeProfileId: null,
        settings: { telemetryDisabled: true },
      });
    const state = loadState();
    expect(state.version).toBe(CURRENT_STATE_VERSION);
    expect(state.profileRecords).toEqual({});
    expect(state.settings).not.toHaveProperty("telemetryDisabled");
  });

  it("falls back to a legacy storage key when the current key is absent", () => {
    if (!officeRuntime?.roamingSettings) throw new Error("setup");
    officeRuntime.roamingSettings.get = (key: string) =>
      key === "ToneForge.State.v9"
        ? null
        : JSON.stringify({
            version: 1,
            profiles: [],
            semanticProfileRecords: {},
            activeSemanticProfileId: null,
            ignoredFindings: [],
            reviewedFindings: [],
            deterministicReviewSession: null,
            activeProfileId: null,
            settings: { telemetryDisabled: true },
          });
    const state = loadState();
    expect(state.version).toBe(CURRENT_STATE_VERSION);
    expect(state.profileRecords).toEqual({});
  });

  it("purges a legacy plaintext key from both storage paths", async () => {
    if (!officeRuntime?.roamingSettings) throw new Error("setup");
    const values = new Map<string, unknown>();
    officeRuntime.roamingSettings.get = (key) => values.get(key) ?? null;
    officeRuntime.roamingSettings.set = (key, value) => values.set(key, value);
    officeRuntime.roamingSettings.remove = (key) => values.delete(key);
    values.set(
      "ToneForge.State.v3",
      JSON.stringify({
        version: 3,
        profiles: [],
        settings: {
          openAiApiKey: "sk-legacy-secret-value",
          llmProvider: "openai",
        },
      }),
    );
    window.localStorage.setItem(
      "ToneForge.State.v3",
      JSON.stringify({
        version: 3,
        profiles: [],
        settings: { openAiApiKey: "sk-legacy-secret-value" },
      }),
    );

    const state = loadState();
    expect(state.settings).not.toHaveProperty("openAiApiKey");
    expect(state.settings).not.toHaveProperty("spotReviewConsent");
    expect(values.has("ToneForge.State.v3")).toBe(false);
    expect(window.localStorage.getItem("ToneForge.State.v3")).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(String(values.get("ToneForge.State.v16"))).not.toContain("openAiApiKey");
  });

  it("round-trips decisionFallbackPolicy through Office roamingSettings", async () => {
    if (!officeRuntime?.roamingSettings) throw new Error("setup");
    let persisted: unknown = null;
    officeRuntime.roamingSettings.get = (key: string) =>
      key === "ToneForge.State.v16" ? (persisted as string) : null;
    officeRuntime.roamingSettings.set = (_key: string, value: unknown) => {
      persisted = value;
    };

    const initial = loadState();
    saveState({
      ...initial,
      settings: { ...initial.settings, decisionFallbackPolicy: "general_model" },
    });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(String(persisted)).toContain("general_model");
    expect(loadState().settings.decisionFallbackPolicy).toBe("general_model");
  });

  it("clear-secret selects mock without changing consent", () => {
    window.localStorage.setItem(
      "ToneForge.State.v3",
      JSON.stringify({
        version: 3,
        profiles: [],
        settings: {
          openAiApiKey: "sk-legacy-secret-value",
          llmProvider: "openai",
        },
      }),
    );

    const state = clearPersistedCredentials();
    expect(state.settings.llmProvider).toBe("mock");
    expect(state.settings.openAiCredentialMode).toBe("broker");
    expect(state.settings).not.toHaveProperty("spotReviewConsent");
    expect(state.settings).not.toHaveProperty("fullDocumentReviewConsent");
    expect(JSON.stringify(state)).not.toContain("openAiApiKey");
  });
});
