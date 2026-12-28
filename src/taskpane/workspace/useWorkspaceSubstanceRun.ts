/**
 * The Substance run controller for the review workspace (Batch 17 / W2.7b).
 *
 * It keeps the Batch 11 run-panel contract: the local size read sends nothing,
 * the persisted feature flag is granted inline through the single consent
 * writer, and only Send mints the transient run confirmation that lets the
 * engine extract claims. The finished report is handed to the caller, which
 * owns it above the page; the in-memory extraction cache is cleared on revoke,
 * document switch and unmount.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CONSISTENCY_DEFAULT_MAX_ADJUDICATIONS,
  CONSISTENCY_DEFAULT_MAX_PER_SUBJECT,
  buildPreflight,
  createDecisionCache,
  createExtractionCache,
  runConsistencyReview,
  type ConsistencyPreflight,
  type ConsistencyProgress,
  type ConsistencyReport,
  type ExtractionCache,
} from "../../analysis/consistency";
import { buildConsistencyDocument, type DocumentStructure } from "../../analysis/structure";
import { getStructuredSnapshot } from "../../word/documentReader";
import { openDocumentId } from "../../word/openDocument";
import { hashText } from "../../shared/utils/text";
import { loadState } from "../../core/state/persistence";
import { grantFeatureConsent, registerFeatureWork } from "../settings/aiConsentActions";
import {
  decisionModelFromState,
  decisionProviderFromState,
  generalModelFromState,
  generalProviderFromState,
  generalProviderNameFromState,
  isGeneralRoleConfigured,
} from "../settings/providerComposition";
import { substanceModelsFromState } from "../settings/toneRole";
import { usePersistedState } from "../state/usePersistedState";
import { wordsOnly } from "./useWorkspaceStale";
import { deriveRunPanelState, type RunPanelModel } from "./runPanelModel";
import { mintRunConfirmation } from "./runConfirmation";
import { followAbort, type RunExecution, type RunOutcome } from "./runExecution";
import { runFailure } from "./runFailure";
import { coordinateRecheck } from "./recheck/recheckCoordinator";
import type { SessionGrant } from "./recheck/sessionGrant";
import type { NoteWithSentence } from "../../analysis/consistency/contracts/request";

const CANCELLED_RUN_NOTICE =
  "Consistency run cancelled. Any results from it are partial and do not complete a review of the document.";
const CONSENT_REVOKED_NOTICE =
  "Substance consent was revoked in Settings, AI. The run was stopped and its cached document text was cleared.";

interface RunDocument {
  disclosure: ConsistencyPreflight;
  text: string;
  sections: string[];
  revision: string;
}

function runDocumentFromCandidate(
  candidate: Awaited<ReturnType<typeof getStructuredSnapshot>>,
): RunDocument {
  const { text, sections, revision } = buildConsistencyDocument(candidate);
  return {
    disclosure: buildPreflight({
      text,
      maxPerSubject: CONSISTENCY_DEFAULT_MAX_PER_SUBJECT,
      maxAdjudications: CONSISTENCY_DEFAULT_MAX_ADJUDICATIONS,
      allowUnredacted: true,
    }),
    text,
    sections,
    revision,
  };
}

export interface WorkspaceSubstanceRun {
  runPanel: RunPanelModel;
  progress: ConsistencyProgress | null;
  cancelled: boolean;
  message: string | null;
  notice: string | null;
  /** The words of the document are no longer those the last review read. */
  stale: boolean;
  allow: () => void;
  send: () => void;
  /** Send again within the grant the last Send gave; otherwise ask for Send. */
  recheck: () => void;
  cancel: () => void;
  /** Run as part of a combined Send; the outcome also reaches this hook's state. */
  run: (execution: RunExecution) => Promise<RunOutcome<ConsistencyReport>>;
  words: number | null;
  /** End the session grant: the next re-check asks for Send again. */
  stopRechecks: () => void;
}

export interface WorkspaceSubstanceRunOptions {
  onResult: (report: ConsistencyReport | null) => void;
  /** Explanatory notes to send too: none unless the author asked for notes to be read. */
  notes?: (() => readonly NoteWithSentence[]) | undefined;
  /** The document as last read, so that the size shown follows each edit. */
  live?: DocumentStructure | null | undefined;
}

/** Own one Substance run for the workspace page. */
export function useWorkspaceSubstanceRun({
  onResult,
  notes = () => [],
  live = null,
}: WorkspaceSubstanceRunOptions): WorkspaceSubstanceRun {
  const persisted = usePersistedState();
  const [runDocument, setRunDocument] = useState<RunDocument | null>(null);
  const [progress, setProgress] = useState<ConsistencyProgress | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [extractionCache] = useState<ExtractionCache>(() => createExtractionCache());
  const [decisionCache] = useState(() => createDecisionCache());
  const [textRead, setTextRead] = useState<string | null>(null);
  const grantRef = useRef<SessionGrant | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const documentIdentityRef = useRef<string | null>(null);
  const runIdRef = useRef(0);
  const revokedRef = useRef(false);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;
  const notesRef = useRef(notes);
  notesRef.current = notes;

  const consentGranted = persisted.settings.consistencyReviewConsent === true;
  const providerConfigured = isGeneralRoleConfigured(persisted);
  const providerName = generalProviderNameFromState(persisted);
  const modelName = substanceModelsFromState(persisted);
  const consentEntry = persisted.settings.aiConsentRecord?.consistencyReview;
  const allowedAt = consentEntry?.action === "granted" ? consentEntry.at : undefined;

  const clearCachesRef = useRef(() => {
    extractionCache.clear();
    decisionCache.clear();
  });
  const clearCaches = clearCachesRef.current;

  const handleRevokedRef = useRef<() => void>(() => undefined);
  handleRevokedRef.current = () => {
    revokedRef.current = true;
    grantRef.current = null;
    runIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    clearCaches();
    setProgress(null);
    setRunDocument(null);
    setCancelled(false);
    setMessage(null);
    setNotice(CONSENT_REVOKED_NOTICE);
    setTextRead(null);
    onResultRef.current(null);
  };

  useEffect(() => {
    const dispose = registerFeatureWork("consistencyReview", () => handleRevokedRef.current());
    return () => {
      dispose();
      abortRef.current?.abort();
      clearCaches();
    };
  }, [clearCaches]);

  /*
   * Measure the document locally only once the panel is ready to send (consent
   * on and a provider configured). This sends nothing and makes no provider call.
   */
  useEffect(() => {
    if (!consentGranted || !providerConfigured || runDocument !== null || progress !== null) return;
    let active = true;
    void (async () => {
      try {
        const snapshot = await getStructuredSnapshot();
        if (!active) return;
        const identity = openDocumentId(snapshot);
        if (documentIdentityRef.current !== null && documentIdentityRef.current !== identity) {
          clearCaches();
        }
        documentIdentityRef.current = identity;
        setRunDocument(runDocumentFromCandidate(snapshot));
      } catch (error: unknown) {
        if (active) setMessage(error instanceof Error ? error.message : String(error));
      }
    })();
    return () => {
      active = false;
    };
  }, [consentGranted, providerConfigured, clearCaches, runDocument, progress]);

  function allow(): void {
    grantFeatureConsent("consistencyReview", "run-panel");
    revokedRef.current = false;
    setMessage(null);
    setNotice(null);
  }

  function cancel(): void {
    abortRef.current?.abort();
    setCancelled(true);
  }

  async function send(execution?: RunExecution): Promise<RunOutcome<ConsistencyReport>> {
    const refuse = (reason: string): RunOutcome<ConsistencyReport> => {
      setMessage(reason);
      return { status: "failed", reason };
    };
    const current = loadState();
    if (current.settings.consistencyReviewConsent !== true) {
      return refuse("Substance review needs its own consent in Settings, AI.");
    }
    if (!isGeneralRoleConfigured(current)) {
      return refuse("No AI provider is configured, so there is nothing to run the review.");
    }

    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    followAbort(execution?.signal, controller);
    revokedRef.current = false;
    setCancelled(false);
    setMessage(null);
    setNotice(null);
    setProgress({ phase: "segmenting", fraction: 0, message: "Reading the document…" });

    try {
      const state = loadState();
      if (state.settings.consistencyReviewConsent !== true) {
        throw new Error("Substance review consent is required in Settings, AI.");
      }
      /*
       * Re-read the document immediately before the run.
       *
       * The preflight measured earlier is a disclosure, not a snapshot to send:
       * after any edit its revision would disagree with `currentRevision()` and
       * every later Send would cancel as stale until the page remounted. The
       * fresh capture also keeps the visible size disclosure current.
       */
      const snapshot = execution?.snapshot ?? (await getStructuredSnapshot());
      if (runIdRef.current !== runId) return { status: "cancelled" };
      const identity = openDocumentId(snapshot);
      if (documentIdentityRef.current !== null && documentIdentityRef.current !== identity) {
        clearCaches();
      }
      documentIdentityRef.current = identity;
      const fresh = runDocumentFromCandidate(snapshot);
      setRunDocument(fresh);
      const providerName = generalProviderNameFromState(state);
      const modelName = generalModelFromState(state) ?? "";
      const confirmation =
        execution?.confirmation ??
        mintRunConfirmation({
          engines: ["substance"],
          runId,
          revision: fresh.revision,
          provider: providerName,
          model: modelName,
          scopeHash: hashText(fresh.text),
        });
      const generalProvider = execution?.providers.general ?? generalProviderFromState(state);
      const decisionProvider = execution?.providers.decision ?? decisionProviderFromState(state);
      const generalModel = generalModelFromState(state);
      const noted = [...notesRef.current()];
      const decisionModel = decisionModelFromState(state);
      const report = await runConsistencyReview(
        {
          consistencyConsent: true,
          document: {
            revision: fresh.revision,
            text: fresh.text,
            sections: fresh.sections,
            ...(noted.length === 0 ? {} : { notes: noted }),
          },
          model: generalModel ?? "",
          allowUnredacted: confirmation.engines.includes("substance"),
        },
        {
          ...(generalProvider === undefined ? {} : { provider: generalProvider }),
          ...(decisionProvider === undefined ? {} : { decisionProvider }),
          decisionFallbackPolicy: state.settings.decisionFallbackPolicy,
          ...(generalModel === undefined ? {} : { generalModel }),
          ...(decisionModel === undefined ? {} : { decisionModel }),
          cache: extractionCache,
          decisionCache,
          signal: controller.signal,
          onProgress: (next) => {
            if (runIdRef.current === runId) setProgress(next);
          },
          currentRevision: async () => (await getStructuredSnapshot()).contentHash,
          isCurrent: () => runIdRef.current === runId,
        },
      );
      if (runIdRef.current !== runId) return { status: "cancelled" };
      if (controller.signal.aborted) {
        setNotice(CANCELLED_RUN_NOTICE);
        setRunDocument(null);
        return { status: "cancelled" };
      }
      grantRef.current = { documentId: identity, provider: providerName, model: modelName };
      onResultRef.current(report);
      setTextRead(wordsOnly(snapshot.nodes));
      setRunDocument(null);
      return { status: "complete", report };
    } catch (error: unknown) {
      if (runIdRef.current !== runId) return { status: "cancelled" };
      const reason = runFailure(error);
      if (controller.signal.aborted) {
        setNotice(CANCELLED_RUN_NOTICE);
      } else {
        setMessage(reason);
      }
      /*
       * Release the captured preflight on every failure so the measurement
       * effect re-reads the document and the next Send retries. A stale
       * cancellation left in place would otherwise keep re-sending the old
       * revision forever.
       */
      setRunDocument(null);
      return controller.signal.aborted ? { status: "cancelled" } : { status: "failed", reason };
    } finally {
      if (runIdRef.current === runId) {
        setProgress(null);
        abortRef.current = null;
      }
    }
  }

  async function recheck(): Promise<void> {
    const state = loadState();
    const snapshot = await getStructuredSnapshot();
    const outcome = await coordinateRecheck({
      grant: grantRef.current,
      request: {
        documentId: openDocumentId(snapshot),
        provider: generalProviderNameFromState(state),
        model: generalModelFromState(state) ?? "",
      },
      consentGranted: state.settings.consistencyReviewConsent === true,
      run: async () => {
        await send();
      },
    });
    if (outcome.status === "needs-send") setMessage(outcome.reason);
  }

  const stale = useMemo(
    () => textRead !== null && live !== null && wordsOnly(live.blocks) !== textRead,
    [textRead, live],
  );
  const words = useMemo(
    () =>
      runDocument === null || live === null
        ? (runDocument?.disclosure.approximateWords ?? null)
        : live.blocks.reduce((total, { text }) => total + (text.match(/\S+/g)?.length ?? 0), 0),
    [runDocument, live],
  );
  const runPanel = deriveRunPanelState({
    consentGranted,
    providerConfigured,
    running: progress !== null,
    providerName,
    modelName,
    wordCount: words,
    notes: notes().length,
    ...(allowedAt === undefined ? {} : { allowedAt }),
  });

  return {
    runPanel,
    progress,
    cancelled,
    message,
    notice,
    stale,
    allow,
    send: () => {
      if (runDocument !== null) void send();
    },
    recheck: () => {
      void recheck().catch((error: unknown) => {
        setMessage(error instanceof Error ? error.message : String(error));
      });
    },
    cancel,
    run: send,
    words,
    stopRechecks: () => {
      grantRef.current = null;
    },
  };
}
