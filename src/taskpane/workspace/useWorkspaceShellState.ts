/**
 * Shared shell state lifted above both pane shells (Batch 17 / D9).
 *
 * The provider is the only caller. `consistencyResult` lives here for the same
 * reason it lived in `PaneRouter`: the run lives on its page, the report lives
 * above it, so navigating between a lens and Settings does not discard a slow,
 * consent-gated run. The semantic status and session are lifted for the same
 * reason. Nothing here is persisted or logged.
 */
import { useState, type Dispatch, type SetStateAction } from "react";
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

export interface WorkspaceShellState {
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

  return {
    consistencyResult,
    setConsistencyResult,
    semanticReviewStatus,
    setSemanticReviewStatus,
    semanticSession,
    setSemanticSession,
  };
}
