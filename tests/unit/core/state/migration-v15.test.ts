import { describe, expect, it } from "vitest";
import { CURRENT_STATE_VERSION, migrate } from "../../../../src/core/state/migration";
import { createEmptyProfile } from "../../../../src/core/domain/StyleProfile";
import { createGovernanceProfile } from "../../../../src/core/domain/GovernanceProfile";
import { ReviewSessionIdentitySchema } from "../../../../src/core/domain/ReviewSession";

const CONNECTION = {
  connectionId: "conn-1",
  provider: "openai",
  authMode: "deploymentManaged",
  status: "connected",
  baseOrigin: { origin: "http://127.0.0.1:8787", classification: "loopbackDevelopment" },
};

function v14(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: 14,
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
    settings: {
      llmProvider: "openai",
      openAiCredentialMode: "broker",
      autoScan: true,
      consistencyReviewConsent: true,
      semanticOptIn: true,
      decisionFallbackPolicy: "general_model",
    },
    providerConnections: { openai: CONNECTION },
    ...overrides,
  };
}

describe("migration v14 to v15", () => {
  it("re-keys provider connections from provider id to connection id", () => {
    const result = migrate(v14());
    expect(result.version).toBe(CURRENT_STATE_VERSION);
    expect(result.providerConnections?.["conn-1"]?.connectionId).toBe("conn-1");
    expect(result.providerConnections?.openai).toBeUndefined();
  });

  it("drops malformed records and collapses duplicate connection ids", () => {
    const result = migrate(
      v14({
        providerConnections: {
          openai: CONNECTION,
          malformed: { connectionId: "", provider: "openai" },
          duplicate: { ...CONNECTION, status: "expired" },
        },
      }),
    );
    expect(Object.keys(result.providerConnections ?? {})).toEqual(["conn-1"]);
    expect(result.providerConnections?.["conn-1"]?.status).toBe("expired");
  });

  it("starts with empty role bindings and the unresolved fallback default", () => {
    const result = migrate(
      v14({
        llmRoleBindings: {
          general: { role: "general", provider: "openai", connectionId: "conn-1" },
        },
      }),
    );
    expect(result.llmRoleBindings).toEqual({});
    expect(result.settings.decisionFallbackPolicy).toBe("unresolved");
  });

  it("keeps other settings and is idempotent on re-migrate", () => {
    const once = migrate(v14());
    expect(once.settings.consistencyReviewConsent).toBe(true);
    expect(once.settings.semanticOptIn).toBe(true);
    expect(migrate(once)).toEqual(once);
  });

  it("handles an empty or non-object connection map", () => {
    expect(migrate(v14({ providerConnections: {} })).providerConnections).toEqual({});
    expect(migrate(v14({ providerConnections: [] })).providerConnections).toEqual({});
    expect(migrate(v14({ providerConnections: "nope" })).providerConnections).toEqual({});
  });
});

describe("governance revision boundary at v15", () => {
  it("normalizes a stored governance version 0 so a review identity still parses", () => {
    const style = createEmptyProfile("Test");
    const governance = createGovernanceProfile(style);
    const stored = { ...governance, version: 0 };
    const migrated = migrate({
      ...v14(),
      version: CURRENT_STATE_VERSION,
      governanceProfiles: { [governance.id]: stored },
      governanceHistory: { [governance.id]: [stored] },
      activeGovernanceProfileId: governance.id,
    });

    const profile = migrated.governanceProfiles[governance.id];
    expect(profile?.version).toBe(1);
    expect(migrated.governanceHistory[governance.id]?.[0]?.version).toBe(1);
    expect(
      ReviewSessionIdentitySchema.safeParse({
        documentId: "doc-1",
        documentVersion: "v1",
        contentHash: "hash",
        structuralHash: "shape",
        profileId: style.id,
        profileRevision: 1,
        governancePolicyRevision: profile?.version,
        coverageFingerprint: "fp",
      }).success,
    ).toBe(true);
  });
});
