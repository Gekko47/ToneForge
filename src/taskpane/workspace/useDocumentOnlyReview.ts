/**
 * One-shot controller for the document-only Style page (Batch 13 / D15).
 *
 * Starts one scan on mount, aborts it on unmount, and does not subscribe to the
 * document observer — typing in Word never triggers a rescan. `retry` starts a
 * fresh attempt only when the user asks for one.
 */
import { useCallback, useEffect, useState } from "react";
import { runDocumentOnlyScan, type DeterministicReviewReport } from "./services/documentOnlyReview";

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

export function useDocumentOnlyReview(): DocumentOnlyReviewController {
  const [status, setStatus] = useState<DocumentOnlyReviewStatus>("idle");
  const [report, setReport] = useState<DeterministicReviewReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setStatus("scanning");
    setError(null);
    setReport(null);
    runDocumentOnlyScan({ signal: controller.signal })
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
  }, [attempt]);

  const retry = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  const rescan = useCallback(async (): Promise<DeterministicReviewReport | null> => {
    setStatus("scanning");
    setError(null);
    try {
      const next = await runDocumentOnlyScan({});
      setReport(next);
      setStatus("ready");
      return next;
    } catch (cause: unknown) {
      setError(messageOf(cause));
      setStatus("error");
      return null;
    }
  }, []);

  return { status, report, error, retry, rescan };
}
