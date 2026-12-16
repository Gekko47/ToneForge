import { probeWordCapabilities, type WordCapabilities } from "../word/capabilityProbe";
import {
  getUnsupportedChanges,
  getUnsupportedRangeReason,
  setStage01Passed,
} from "../word/revisionAdapter";
import type { Change } from "../core/domain/Change";

const TRACKED_EDITING_KEY = "ToneForge.TrackedEditingEnabled";

export interface TrackedEditingPreparation {
  enabled: boolean;
  capabilities: WordCapabilities | null;
  unsupportedChangeIds: string[];
  error: string | null;
  warnings: string[];
}

function readEnabled(): boolean {
  try {
    return window.localStorage.getItem(TRACKED_EDITING_KEY) !== "false";
  } catch {
    return true;
  }
}

/**
 * Set once `prepareTrackedEditing` has probed this host at least once.
 *
 * Module-scoped rather than persisted: readiness is a property of the running
 * host, not of the user, and a persisted "ready" would be a lie about a host that
 * has not been seen since the last session.
 */
let trackedEditingPrepared = false;

export function isTrackedEditingEnabled(): boolean {
  return readEnabled();
}

export function setTrackedEditingEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(TRACKED_EDITING_KEY, String(enabled));
  } catch {
    // The in-memory gate is still updated when storage is unavailable.
  }
  if (!enabled) setStage01Passed(false);
}

/**
 * Whether a persisted capability probe has been taken on this host.
 *
 * The preference defaults to enabled, so the *intent* is on before anything has
 * been probed. The *readiness* is not: `STAGE_01_PASSED` in the revision adapter
 * stays false until `prepareTrackedEditing` has probed the real host. Reporting
 * the preference as if it were readiness would tell the user their host is ready
 * before anything has checked, so the two are kept separate (ADR-0058).
 */
export function isTrackedEditingReadinessKnown(): boolean {
  return trackedEditingPrepared;
}

export function getUnsupportedChangeIds(
  changes: readonly Change[],
  capabilities: WordCapabilities,
): string[] {
  return getUnsupportedChanges(changes, capabilities).map((item) => item.changeId);
}

/** Probe and arm the sole mutation adapter immediately before strict Apply. */
export async function prepareTrackedEditing(
  changes: readonly Change[],
): Promise<TrackedEditingPreparation> {
  if (!isTrackedEditingEnabled()) {
    setStage01Passed(false);
    return {
      enabled: false,
      capabilities: null,
      unsupportedChangeIds: [],
      error: "Tracked editing is disabled. Enable it in Settings before applying.",
      warnings: [],
    };
  }

  // From here the host has been, or is about to be, probed for real.
  let capabilities: WordCapabilities;
  try {
    capabilities = await probeWordCapabilities();
  } catch {
    setStage01Passed(false);
    return {
      enabled: true,
      capabilities: null,
      unsupportedChangeIds: changes.map((change) => change.id),
      error: "This Word host could not be probed for tracked editing, so nothing was armed.",
      warnings: [],
    };
  }
  trackedEditingPrepared = true;
  if (!capabilities.supportsRevisions) {
    setStage01Passed(false);
    return {
      enabled: true,
      capabilities,
      unsupportedChangeIds: changes.map((change) => change.id),
      error: "This Word host does not expose the revision capability required for tracked editing.",
      warnings: [],
    };
  }

  const warnings: string[] = [];
  if (capabilities.supportsInsertOoxml === false) {
    warnings.push("OOXML insertion (revisions will be authored under the signed-in user)");
  }
  if (capabilities.supportsTrackedChangeInspection !== true) {
    setStage01Passed(false);
    return {
      enabled: true,
      capabilities,
      unsupportedChangeIds: changes.map((change) => change.id),
      error:
        "This Word host does not support tracked change inspection, so revision overlap cannot be verified.",
      warnings,
    };
  }
  if (changes.length === 0) {
    setStage01Passed(false);
    return {
      enabled: true,
      capabilities,
      unsupportedChangeIds: [],
      error: "No changes were supplied, so tracked editing was not armed for apply.",
      warnings,
    };
  }

  const unsupportedChangeIds = getUnsupportedChangeIds(changes, capabilities);
  if (unsupportedChangeIds.length > 0) {
    setStage01Passed(false);
    return {
      enabled: true,
      capabilities,
      unsupportedChangeIds,
      error: "The Word host does not support every operation required by this plan.",
      warnings,
    };
  }

  const unsupportedRanges = changes.flatMap((change) => {
    const reason = getUnsupportedRangeReason(change);
    return reason === undefined ? [] : [{ id: change.id, reason }];
  });
  if (unsupportedRanges.length > 0) {
    setStage01Passed(false);
    return {
      enabled: true,
      capabilities,
      unsupportedChangeIds: unsupportedRanges.map((entry) => entry.id),
      error: unsupportedRanges[0]?.reason ?? "The plan contains an unsupported range unit.",
      warnings,
    };
  }

  setStage01Passed(true, capabilities);
  return {
    enabled: true,
    capabilities,
    unsupportedChangeIds: [],
    error: null,
    warnings,
  };
}
