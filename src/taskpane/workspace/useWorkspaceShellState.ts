/**
 * Shared shell state lifted above both pane shells (Batch 17 / D9).
 *
 * The provider is the only caller. `consistencyResult` lives here for the same
 * reason it lived in `PaneRouter`: the run lives on its page, the report lives
 * above it, so navigating between a lens and Settings does not discard a slow,
 * consent-gated run. The semantic status and session are lifted for the same
 * reason. Nothing here is persisted or logged.
 */
import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";
import type { DocumentStructure } from "../../analysis/structure";
import type { ToneReport } from "../../analysis/tone/contracts/report";
import type { StyleScan } from "./useDocumentOnlyReview";
import { registerFeatureWork } from "../settings/aiConsentActions";
import type { ConsistencyReport } from "../../analysis/consistency/contracts/report";
import type { SemanticFailureCode } from "../../analysis/semantic/failures";
import type { SemanticReviewSession } from "../../core/domain/SemanticReviewSession";

export interface SemanticReviewStatus {
  heldChars: number | null;
  preservationRefused: boolean;
  /**
   * The code the run ended on, when it failed.
   *
   * Carried here for the same reason the refusal is: the troubleshooting panel
   * is reached after the page has been navigated away from, which is exactly
   * when a failure needs explaining and the page that knows is gone.
   */
  failureCode: SemanticFailureCode | null;
}

/** A finished tone review and what is needed to navigate to its passages. */
export interface ToneResult {
  report: ToneReport;
  fullText: string;
  blocks: DocumentStructure["blocks"];
}

/** What the pane header and Home show about the workspace. */
export interface WorkspaceSummary {
  open: number;
  openByLens: { style: number; tone: number; substance: number };
  scanning: boolean;
  running: boolean;
  stale: boolean;
  error: "none" | "scan" | "host";
  finishedAt: string | null;
  sheetOpen: boolean;
}

/** The last finished AI run, for the run bar's result line. */
export interface AiRunRecord {
  words: number | null;
  at: string;
}

export interface WorkspaceShellState {
  styleScan: StyleScan | null;
  setStyleScan: Dispatch<SetStateAction<StyleScan | null>>;
  /** Bumped by *Scan now*; the workspace re-scans when it changes. */
  scanRequest: number;
  requestScan: () => void;
  /** Bumped when the host reports the content moved under a workspace page. */
  contentSignal: number;
  signalContentChange: () => void;
  workspaceSummary: WorkspaceSummary | null;
  setWorkspaceSummary: Dispatch<SetStateAction<WorkspaceSummary | null>>;
  aiRun: AiRunRecord | null;
  setAiRun: Dispatch<SetStateAction<AiRunRecord | null>>;
  toneResult: ToneResult | null;
  setToneResult: Dispatch<SetStateAction<ToneResult | null>>;
  consistencyResult: ConsistencyReport | null;
  setConsistencyResult: Dispatch<SetStateAction<ConsistencyReport | null>>;
  semanticReviewStatus: SemanticReviewStatus | null;
  setSemanticReviewStatus: Dispatch<SetStateAction<SemanticReviewStatus | null>>;
  semanticSession: SemanticReviewSession | null;
  setSemanticSession: Dispatch<SetStateAction<SemanticReviewSession | null>>;
}

/** Own the lifted report, semantic status and semantic session for one router. */
export function useWorkspaceShellState(): WorkspaceShellState {
  /*
   * The finished consistency report, and nothing else about the review.
   *
   * The run itself — preflight, progress, cancellation, the abort handle — lives
   * on the workspace page. This copy of the report stays above both shells so a
   * lens switch, a settings visit or a profile activation does not discard it.
   */
  const [consistencyResult, setConsistencyResult] = useState<ConsistencyReport | null>(null);
  /*
   * Tone results hold document excerpts, so withdrawing Tone consent clears them
   * wherever the user is. Held here because this outlives every page.
   */
  const [toneResult, setToneResult] = useState<ToneResult | null>(null);
  useEffect(() => {
    let dispose = (): void => undefined;
    const register = (): void => {
      // Revocation drops every listener, so this one registers itself again.
      dispose = registerFeatureWork("toneReview", () => {
        setToneResult(null);
        register();
      });
    };
    register();
    return () => dispose();
  }, []);
  /*
   * What Semantic Review is currently holding, for the Troubleshooting panel.
   *
   * `null` is distinct from `false`: the page not having been opened is not a
   * fault, and reporting it as one would put a blocker on a panel that has none.
   */
  const [semanticReviewStatus, setSemanticReviewStatus] = useState<SemanticReviewStatus | null>(
    null,
  );
  /*
   * The semantic review session, held above the page so navigating to Settings
   * does not throw away a paid provider call. The page owns the actions; this
   * owns what survives a navigation.
   */
  const [semanticSession, setSemanticSession] = useState<SemanticReviewSession | null>(null);
  const [styleScan, setStyleScan] = useState<StyleScan | null>(null);
  const [scanRequest, setScanRequest] = useState(0);
  const requestScan = useCallback(() => setScanRequest((value) => value + 1), []);
  const [contentSignal, setContentSignal] = useState(0);
  const signalContentChange = useCallback(() => setContentSignal((value) => value + 1), []);
  const [workspaceSummary, setWorkspaceSummary] = useState<WorkspaceSummary | null>(null);
  const [aiRun, setAiRun] = useState<AiRunRecord | null>(null);

  return {
    styleScan,
    setStyleScan,
    scanRequest,
    requestScan,
    contentSignal,
    signalContentChange,
    workspaceSummary,
    setWorkspaceSummary,
    aiRun,
    setAiRun,
    toneResult,
    setToneResult,
    consistencyResult,
    setConsistencyResult,
    semanticReviewStatus,
    setSemanticReviewStatus,
    semanticSession,
    setSemanticSession,
  };
}
