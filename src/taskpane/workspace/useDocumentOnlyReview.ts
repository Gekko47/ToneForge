/**
 * One-shot controller for the Style review (Batch 13 / D15, Batch 17).
 *
 * Starts one scan on mount (or reuses the lifted report while the text is
 * unchanged), aborts it on unmount, and does not subscribe to the
 * document observer — typing in Word never triggers a rescan. `retry` starts a
 * fresh attempt only when the user asks for one. The workspace controller
 * chooses the active-profile review when a profile exists and reserves the
 * document-only policy for the genuinely profile-free path.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { currentContentHash } from "../../word/contentHash";
import {
  createGovernanceProfile,
  type GovernanceProfile,
} from "../../core/domain/GovernanceProfile";
import { resolveResolvedPolicy, type ResolvedPolicy } from "../../core/domain/ResolvedPolicy";
import type { StyleProfile } from "../../core/domain/StyleProfile";
import { loadState } from "../../core/state/persistence";
import { timed } from "../../shared/utils/stepTimer";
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
  /** Scan again only if the text is no longer what the report was made from; true if it did. */
  refresh: () => Promise<boolean>;
  /** The governance policy in force now; none for the profile-free checks. */
  governance: () => GovernanceProfile | undefined;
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
function activeStandard(): { profile: StyleProfile; governance: GovernanceProfile } | null {
  const state = loadState();
  const profile = selectActiveProfile(state, "deterministic");
  if (profile === null) return null;
  const record = selectActiveRecord(state);
  const governance =
    (record === null ? null : selectGovernancePolicy(state, record.id)) ??
    createGovernanceProfile(profile);
  return { profile, governance };
}

function activeResolvedPolicy(): ResolvedPolicy {
  const active = activeStandard();
  if (active === null) throw new Error("The active style profile could not be found.");
  return resolveResolvedPolicy(active.profile, active.governance);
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

/** The last finished scan, held above the page so returning need not re-read. */
export interface StyleScan {
  readonly report: DeterministicReviewReport;
  /** Mode, profile revision and policy version the report was made under. */
  readonly key: string;
  /** The last explicit scan request the report answers. */
  readonly request: number;
  /** When the scan finished. */
  readonly at: string;
}

export interface StyleScanStore {
  readonly scan: StyleScan | null;
  readonly setScan: (scan: StyleScan) => void;
  /** Bumped by an explicit *Scan now*. */
  readonly request: number;
}

function scanKey(mode: ReviewMode): string {
  if (mode === "document-only") return mode;
  const active = activeStandard();
  if (active === null) return mode;
  const { profile, governance } = active;
  return `${mode}:${profile.id}:${profile.revision}:${governance.version}`;
}

function useDeterministicReview(
  mode: ReviewMode,
  lifted?: StyleScanStore,
): DocumentOnlyReviewController {
  const [status, setStatus] = useState<DocumentOnlyReviewStatus>("idle");
  const [report, setReport] = useState<DeterministicReviewReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const reportRef = useRef(report);
  reportRef.current = report;
  /* The latest rescan wins, whatever order they finish in. */
  const latestRescan = useRef(0);
  const liftedRef = useRef(lifted);
  liftedRef.current = lifted;
  const request = lifted?.request ?? 0;

  const keep = useCallback(
    (next: DeterministicReviewReport): void => {
      const store = liftedRef.current;
      store?.setScan({
        report: next,
        key: scanKey(mode),
        request: store.request,
        at: new Date().toISOString(),
      });
    },
    [mode],
  );

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const runScan: ScanRunner = mode === "profile" ? runActiveProfileScan : runDocumentOnlyScan;
    const cached = liftedRef.current?.scan ?? null;
    const reusable =
      attempt === 0 &&
      cached !== null &&
      cached.key === scanKey(mode) &&
      cached.request === request;
    if (reusable) {
      setReport(cached.report);
      setStatus("ready");
      setError(null);
      // A freshness check: read for itself, and scan only if the text moved.
      void currentContentHash()
        .then((hash) => {
          if (active && hash !== cached.report.documentIdentity.contentHash) {
            setAttempt((value) => value + 1);
          }
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }
    setStatus("scanning");
    setError(null);
    setReport(null);
    runScan({ signal: controller.signal })
      .then((next) => {
        if (!active) return;
        keep(next);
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
  }, [attempt, mode, request, keep]);

  const retry = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  const rescan = useCallback(async (): Promise<DeterministicReviewReport | null> => {
    const runScan: ScanRunner = mode === "profile" ? runActiveProfileScan : runDocumentOnlyScan;
    const turn = latestRescan.current + 1;
    latestRescan.current = turn;
    setStatus("scanning");
    setError(null);
    try {
      const next = await runScan({});
      if (latestRescan.current !== turn) return next;
      keep(next);
      setReport(next);
      setStatus("ready");
      return next;
    } catch (cause: unknown) {
      if (latestRescan.current !== turn) return null;
      setError(messageOf(cause));
      setStatus("error");
      return null;
    }
  }, [mode, keep]);

  const refresh = useCallback(async (): Promise<boolean> => {
    const shown = reportRef.current;
    if (shown === null) return false;
    try {
      const hash = await timed("4 read to confirm change", currentContentHash);
      if (hash === shown.documentIdentity.contentHash) return false;
      return (await rescan()) !== null;
    } catch {
      // The document is not readable right now; keep what is shown.
      return false;
    }
  }, [rescan]);

  const governance = useCallback(
    () => (mode === "profile" ? activeStandard()?.governance : undefined),
    [mode],
  );

  return { status, report, error, retry, rescan, refresh, governance };
}

export function useDocumentOnlyReview(): DocumentOnlyReviewController {
  return useDeterministicReview("document-only");
}

/** Workspace Style controller: profile-aware review when a profile is active. */
export function useWorkspaceStyleReview(
  hasProfile: boolean,
  lifted?: StyleScanStore,
): DocumentOnlyReviewController {
  return useDeterministicReview(hasProfile ? "profile" : "document-only", lifted);
}
