import { describe, expect, it } from "vitest";
import {
  AI_CONSENT_FEATURES,
  AiConsentEntrySchema,
  AiConsentRecordSchema,
  parseAiConsentRecord,
} from "../../../../src/core/state/aiConsentRecord";
import { CURRENT_STATE_VERSION, migrate } from "../../../../src/core/state/migration";
import { loadState, saveState } from "../../../../src/core/state/index";

const AT = "2026-12-19T10:00:00.000Z";

function v15(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: 15,
    profileRecords: {},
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
    activeProfileId: null,
    settings: {
      llmProvider: "openrouter",
      openAiCredentialMode: "broker",
      autoScan: false,
      consistencyReviewConsent: true,
      semanticOptIn: true,
      decisionFallbackPolicy: "general_model",
    },
    providerConnections: {
      "conn-1": {
        connectionId: "conn-1",
        provider: "openrouter",
        authMode: "brokerApiKey",
        status: "connected",
        baseOrigin: {
          origin: "http://127.0.0.1:8787",
          classification: "loopbackDevelopment",
        },
      },
    },
    llmRoleBindings: {
      general: { role: "general", provider: "openrouter", connectionId: "conn-1" },
    },
    ...overrides,
  };
}

describe("AI consent record schema", () => {
  it("keeps only the feature keys and latest metadata entry", () => {
    expect(Object.keys(AiConsentRecordSchema.shape)).toEqual([...AI_CONSENT_FEATURES]);
    expect(Object.keys(AiConsentEntrySchema.shape)).toEqual(["action", "at", "via"]);
    expect(AI_CONSENT_FEATURES).toEqual([
      "semanticReview",
      "consistencyReview",
      "toneReview",
      "earlierReview",
    ]);
  });

  it("accepts the latest grant per feature", () => {
    const parsed = AiConsentRecordSchema.parse({
      semanticReview: { action: "granted", at: AT, via: "settings" },
      consistencyReview: { action: "granted", at: AT, via: "run-panel" },
      toneReview: { action: "revoked", at: AT, via: "settings" },
    });
    expect(parsed.toneReview).toEqual({ action: "revoked", at: AT, via: "settings" });
  });

  it("rejects unknown keys and malformed metadata", () => {
    expect(
      AiConsentRecordSchema.safeParse({
        toneReview: { action: "granted", at: AT, via: "settings" },
        secret: "text",
      }).success,
    ).toBe(false);
    expect(
      AiConsentRecordSchema.safeParse({
        toneReview: { action: "granted", at: AT, via: "settings", excerpt: "sample" },
      }).success,
    ).toBe(false);
    expect(
      AiConsentRecordSchema.safeParse({
        toneReview: { action: "maybe", at: AT, via: "settings" },
      }).success,
    ).toBe(false);
    expect(
      AiConsentRecordSchema.safeParse({
        toneReview: { action: "granted", at: "not-a-date", via: "settings" },
      }).success,
    ).toBe(false);
  });

  it("discards a malformed record rather than trusting metadata", () => {
    expect(parseAiConsentRecord(undefined)).toEqual({});
    expect(parseAiConsentRecord({ toneReview: { action: "granted" } })).toEqual({});
    expect(
      parseAiConsentRecord({
        toneReview: { action: "granted", at: AT, via: "settings" },
      }),
    ).toEqual({ toneReview: { action: "granted", at: AT, via: "settings" } });
  });
});

describe("state v16 migration and persistence", () => {
  it("migrates v15 to current with Tone consent off and an empty record", () => {
    const result = migrate(v15());
    expect(result.version).toBe(CURRENT_STATE_VERSION);
    expect(CURRENT_STATE_VERSION).toBe(18);
    expect(result.settings.toneReviewConsent).toBe(false);
    expect(result.settings.aiConsentRecord).toEqual({});
    // Existing settings and bindings survive untouched.
    expect(result.settings.semanticOptIn).toBe(true);
    expect(result.settings.consistencyReviewConsent).toBe(true);
    expect(result.settings.autoScan).toBe(false);
    expect(result.settings.decisionFallbackPolicy).toBe("general_model");
    expect(result.providerConnections?.["conn-1"]?.status).toBe("connected");
    expect(result.llmRoleBindings?.general?.connectionId).toBe("conn-1");
  });

  it("never carries a pre-existing Tone consent forward from a v15 payload", () => {
    const result = migrate(
      v15({
        settings: {
          ...(v15().settings as Record<string, unknown>),
          toneReviewConsent: true,
          aiConsentRecord: {
            toneReview: { action: "granted", at: AT, via: "settings" },
          },
        },
      }),
    );
    expect(result.settings.toneReviewConsent).toBe(false);
    expect(result.settings.aiConsentRecord).toEqual({});
  });

  it("re-derives consent flags from strict booleans and drops corrupt records", () => {
    const result = migrate({
      version: CURRENT_STATE_VERSION,
      profileRecords: {},
      settings: {
        semanticOptIn: 1,
        consistencyReviewConsent: "true",
        toneReviewConsent: "yes",
        aiConsentRecord: { toneReview: { action: "granted", at: "bad", via: "settings" } },
      },
    });
    expect(result.settings.semanticOptIn).toBe(false);
    expect(result.settings.consistencyReviewConsent).toBe(false);
    expect(result.settings.toneReviewConsent).toBe(false);
    expect(result.settings.aiConsentRecord).toEqual({});
  });

  it("reads a v15 legacy key, heals it to the current version, and round-trips the record", () => {
    const office = (
      globalThis as unknown as {
        Office?: {
          roamingSettings?: {
            get: (key: string) => unknown;
            set: (key: string, value: unknown) => void;
          };
        };
      }
    ).Office?.roamingSettings;
    if (!office) throw new Error("expected the shared Office host");
    office.set("ToneForge.State.v15", JSON.stringify(v15()));

    const loaded = loadState();
    expect(loaded.version).toBe(18);
    expect(loaded.settings.semanticOptIn).toBe(true);
    expect(loaded.settings.toneReviewConsent).toBe(false);
    expect(loaded.settings.aiConsentRecord).toEqual({});
    expect(office.get("ToneForge.State.v15")).toBeUndefined();
    expect(String(office.get("ToneForge.State.v18"))).toContain('"version":18');

    const entry = { action: "granted" as const, at: AT, via: "run-panel" as const };
    saveState({
      ...loaded,
      settings: {
        ...loaded.settings,
        toneReviewConsent: true,
        aiConsentRecord: { toneReview: entry },
      },
    });
    const roundTripped = loadState();
    expect(roundTripped.settings.toneReviewConsent).toBe(true);
    expect(roundTripped.settings.aiConsentRecord.toneReview).toEqual(entry);
  });
});
