/**
 * One-shot controller for the Style review (Batch 13 / D15, Batch 17).
 *
 * Starts one scan on mount, aborts it on unmount, and does not subscribe to the
 * document observer — typing in Word never triggers a rescan. `retry` starts a
 * fresh attempt only when the user asks for one. The workspace controller
 * chooses the active-profile review when a profile exists and reserves the
 * document-only policy for the genuinely profile-free path.
 */
import { useCallback, useEffect, useState } from "react";
import { createGovernanceProfile } from "../../core/domain/GovernanceProfile";
import { resolveResolvedPolicy, type ResolvedPolicy } from "../../core/domain/ResolvedPolicy";
import { loadState } from "../../core/state/persistence";
import {
  selectActiveProfile,
  selectActiveRecord,
  selectGovernancePolicy,
} from "../../core/state/profileSelectors";
import {
  runDocumentOnlyScan,
  runProfileReviewScan,
  type DeterministicReviewReport,
} from "./services/documentOnlyReview";

export type DocumentOnlyReviewStatus = "idle" | "scanning" | "ready" | "error";

export interface DocumentOnlyReviewController {
  status: DocumentOnlyReviewStatus;
  report: DeterministicReviewReport | null;
  error: string | null;
  retry: () => void;
  /** Re-run the live scan now and return the fresh report (used after Apply). */
  rescan: () => Promise<DeterministicReviewReport | null>;
}

function messageOf(cause: unknown): string {
  if (cause instanceof Error && cause.message.trim().length > 0) return cause.message;
  return "The document could not be read.";
}

/**
 * Resolve the active deterministic profile and its governance policy.
 *
 * Read at scan time rather than captured from a render: an adoption rescan
 * must observe the revision it just saved, not the policy the page started
 * with.
 */
function activeResolvedPolicy(): ResolvedPolicy {
  const state = loadState();
  const profile = selectActiveProfile(state, "deterministic");
  if (profile === null) throw new Error("The active style profile could not be found.");
  const record = selectActiveRecord(state, "deterministic");
  const governance =
    (record === null ? null : selectGovernancePolicy(state, record.id)) ??
    createGovernanceProfile(profile);
  return resolveResolvedPolicy(profile, governance);
}

async function runActiveProfileScan(options: {
  signal?: AbortSignal;
}): Promise<DeterministicReviewReport> {
  const resolvedPolicy = activeResolvedPolicy();
  return runProfileReviewScan({
    resolvedPolicy,
    ...(options.signal === undefined ? {} : { signal: options.signal }),
  });
}

type ScanRunner = (options: { signal?: AbortSignal }) => Promise<DeterministicReviewReport>;
type ReviewMode = "document-only" | "profile";

function useDeterministicReview(mode: ReviewMode): DocumentOnlyReviewController {
  const [status, setStatus] = useState<DocumentOnlyReviewStatus>("idle");
  const [report, setReport] = useState<DeterministicReviewReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const runScan: ScanRunner = mode === "profile" ? runActiveProfileScan : runDocumentOnlyScan;
    setStatus("scanning");
    setError(null);
    setReport(null);
    runScan({ signal: controller.signal })
      .then((next) => {
        if (!active) return;
        setReport(next);
        setStatus("ready");
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return;
        setError(messageOf(cause));
        setStatus("error");
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt, mode]);

  const retry = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  const rescan = useCallback(async (): Promise<DeterministicReviewReport | null> => {
    const runScan: ScanRunner = mode === "profile" ? runActiveProfileScan : runDocumentOnlyScan;
    setStatus("scanning");
    setError(null);
    try {
      const next = await runScan({});
      setReport(next);
      setStatus("ready");
      return next;
    } catch (cause: unknown) {
      setError(messageOf(cause));
      setStatus("error");
      return null;
    }
  }, [mode]);

  return { status, report, error, retry, rescan };
}

export function useDocumentOnlyReview(): DocumentOnlyReviewController {
  return useDeterministicReview("document-only");
}

/** Workspace Style controller: profile-aware review when a profile is active. */
export function useWorkspaceStyleReview(hasProfile: boolean): DocumentOnlyReviewController {
  return useDeterministicReview(hasProfile ? "profile" : "document-only");
}
