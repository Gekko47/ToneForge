/**
 * The single writer for AI feature consent flags and their metadata record.
 *
 * Grants and revokes write only the named feature's flag plus its latest record
 * entry. Revoking also runs any registered cleanup for that feature so active
 * work aborts and in-memory session data clears; the record itself is never read
 * as a permission (the boolean flag remains the gate).
 */
import { loadState, saveState } from "../../core/state/index";
import type { PersistedState } from "../../core/state/persistence";
import { AiConsentRecordSchema, type AiFeature } from "../../core/state/aiConsentRecord";

export type AiConsentVia = "settings" | "run-panel";

type FeatureCleanup = () => void;

const featureWork = new Map<AiFeature, Set<FeatureCleanup>>();

/**
 * Register cleanup for active work belonging to one AI feature. The returned
 * disposer removes it; revoking the feature invokes and clears every listener.
 */
export function registerFeatureWork(feature: AiFeature, cleanup: FeatureCleanup): () => void {
  const listeners = featureWork.get(feature) ?? new Set<FeatureCleanup>();
  listeners.add(cleanup);
  featureWork.set(feature, listeners);
  return () => {
    listeners.delete(cleanup);
    if (listeners.size === 0) featureWork.delete(feature);
  };
}

function clearFeatureWork(feature: AiFeature): void {
  const listeners = featureWork.get(feature);
  if (!listeners) return;
  featureWork.delete(feature);
  listeners.forEach((cleanup) => {
    try {
      cleanup();
    } catch {
      // Revocation already succeeded; one cleanup failing must not block others
      // or restore consent. Callers are expected not to leave a feature active.
    }
  });
}

/** The one persisted flag that each feature's gate reads. */
const FLAGS = {
  semanticReview: "semanticOptIn",
  consistencyReview: "consistencyReviewConsent",
  toneReview: "toneReviewConsent",
  earlierReview: "earlierReviewConsent",
} as const satisfies Record<AiFeature, keyof PersistedState["settings"]>;

function writeConsent(
  feature: AiFeature,
  action: "granted" | "revoked",
  via: AiConsentVia,
  at: string,
): PersistedState {
  const state = loadState();
  const settings = state.settings;
  const record = AiConsentRecordSchema.parse({
    ...settings.aiConsentRecord,
    [feature]: { action, at, via },
  });
  const enabled = action === "granted";
  const withFlag: PersistedState["settings"] = { ...settings, [FLAGS[feature]]: enabled };
  const next: PersistedState = {
    ...state,
    settings: { ...withFlag, aiConsentRecord: record },
  };
  saveState(next);
  return next;
}

/** Grant one feature's consent and record when and where it happened. */
export function grantFeatureConsent(
  feature: AiFeature,
  via: AiConsentVia,
  at: string = new Date().toISOString(),
): PersistedState {
  return writeConsent(feature, "granted", via, at);
}

/** Revoke one feature's consent, record it, and clear its active work. */
export function revokeFeatureConsent(
  feature: AiFeature,
  via: AiConsentVia,
  at: string = new Date().toISOString(),
): PersistedState {
  const next = writeConsent(feature, "revoked", via, at);
  clearFeatureWork(feature);
  return next;
}
