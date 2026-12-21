/**
 * AiReviewSection — the one review surface and its slots.
 *
 * The page owns the run, the progress and the report. This shell renders the
 * page's plain-language purpose, the injected run panel (one consent moment,
 * one primary action), any message/notice, and the completed report. The old
 * disabled-consent blocker and unchecked per-run box are gone: the run panel is
 * the only place consent is gathered, and Send is the only way a run starts.
 */

import React from "react";
import { SECTION_COPY } from "../copy/sectionCopy";
import ConsistencyReviewResults from "./ConsistencyReviewResults";
import type { ConsistencyReport } from "../../analysis/consistency";

export interface AiReviewSectionProps {
  /** The one AI run panel for this review. */
  runPanel: React.ReactNode;
  /** The finished report, held by the pane. */
  result: ConsistencyReport | null;
  message: string | null;
  /** Settled non-error outcome, such as a cancelled or revoked run. */
  notice?: string | null;
  onDismiss: () => void;
}

export default function AiReviewSection({
  runPanel,
  result,
  message,
  notice = null,
  onDismiss,
}: AiReviewSectionProps): React.ReactNode {
  return (
    <section aria-label="Consistency Review" className="tf-governance-reformat">
      <p>{SECTION_COPY["consistencyReview.intro"].thesis}</p>
      <p className="tf-sub">{SECTION_COPY["consistencyReview.scope"].thesis}</p>

      {runPanel}

      {message !== null && (
        <p role="alert" data-testid="ai-review-message">
          {message}
        </p>
      )}

      {notice !== null && <p data-testid="ai-review-notice">{notice}</p>}

      {result !== null ? <ConsistencyReviewResults report={result} onDismiss={onDismiss} /> : null}
    </section>
  );
}
