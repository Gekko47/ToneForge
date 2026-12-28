import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  grantFeatureConsent,
  registerFeatureWork,
  revokeFeatureConsent,
} from "../../../../src/taskpane/settings/aiConsentActions";
import { loadState, saveState } from "../../../../src/core/state/index";
import { semanticGate } from "../../../../src/taskpane/semantic/gates";

const AT = "2026-12-19T10:00:00.000Z";
const REVOKED_AT = "2026-12-19T10:05:00.000Z";

function resetConsent(): void {
  const state = loadState();
  saveState({
    ...state,
    settings: {
      ...state.settings,
      semanticOptIn: false,
      consistencyReviewConsent: false,
      toneReviewConsent: false,
      aiConsentRecord: {},
    },
  });
}

describe("AI consent actions", () => {
  beforeEach(() => {
    resetConsent();
  });

  it("grants one feature without changing any other consent", () => {
    const next = grantFeatureConsent("semanticReview", "settings", AT);

    expect(next.settings.semanticOptIn).toBe(true);
    expect(next.settings.consistencyReviewConsent).toBe(false);
    expect(next.settings.toneReviewConsent).toBe(false);
    expect(next.settings.aiConsentRecord).toEqual({
      semanticReview: { action: "granted", at: AT, via: "settings" },
    });

    const stored = loadState();
    expect(stored.settings.semanticOptIn).toBe(true);
    expect(stored.settings.consistencyReviewConsent).toBe(false);
    expect(stored.settings.toneReviewConsent).toBe(false);
  });

  it("records an inline grant from the run panel as run-panel", () => {
    const next = grantFeatureConsent("toneReview", "run-panel", AT);

    expect(next.settings.toneReviewConsent).toBe(true);
    expect(next.settings.semanticOptIn).toBe(false);
    expect(next.settings.consistencyReviewConsent).toBe(false);
    expect(next.settings.aiConsentRecord.toneReview).toEqual({
      action: "granted",
      at: AT,
      via: "run-panel",
    });
  });

  it("revokes only the named feature, records it, and clears its active work", () => {
    const toneCleanup = vi.fn();
    const semanticCleanup = vi.fn();
    registerFeatureWork("toneReview", toneCleanup);
    registerFeatureWork("semanticReview", semanticCleanup);
    grantFeatureConsent("toneReview", "settings", AT);
    grantFeatureConsent("semanticReview", "settings", AT);

    const next = revokeFeatureConsent("toneReview", "settings", REVOKED_AT);

    expect(next.settings.toneReviewConsent).toBe(false);
    expect(next.settings.semanticOptIn).toBe(true);
    expect(next.settings.aiConsentRecord.toneReview).toEqual({
      action: "revoked",
      at: REVOKED_AT,
      via: "settings",
    });
    expect(toneCleanup).toHaveBeenCalledTimes(1);
    expect(semanticCleanup).not.toHaveBeenCalled();

    // The cleanup was consumed by the revoke; a second revoke does not replay it.
    revokeFeatureConsent("toneReview", "settings", REVOKED_AT);
    expect(toneCleanup).toHaveBeenCalledTimes(1);
  });

  it("allows a cleanup registration to be removed before revoke", () => {
    const cleanup = vi.fn();
    const dispose = registerFeatureWork("consistencyReview", cleanup);
    dispose();
    grantFeatureConsent("consistencyReview", "settings", AT);
    revokeFeatureConsent("consistencyReview", "settings", REVOKED_AT);
    expect(cleanup).not.toHaveBeenCalled();
  });

  it("never treats the consent record as a gate when the flag is off", () => {
    const state = loadState();
    saveState({
      ...state,
      settings: {
        ...state.settings,
        semanticOptIn: false,
        aiConsentRecord: {
          semanticReview: { action: "granted", at: AT, via: "run-panel" },
        },
      },
    });

    const stored = loadState();
    expect(stored.settings.aiConsentRecord.semanticReview?.action).toBe("granted");
    const gate = semanticGate(
      {
        consent: stored.settings.semanticOptIn,
        providerConfigured: true,
        hasProfile: true,
        hasSelection: true,
        reviewing: false,
        applying: false,
        hasProposal: false,
        preservationPassed: false,
        warningsAcknowledged: false,
        selectionChars: 100,
      },
      "review",
    );
    expect(gate.allowed).toBe(false);
    expect(gate.blocker).toMatch(/only if you allow it/i);
  });
});
