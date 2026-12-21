import React from "react";
import AiReviewSection from "../components/AiReviewSection";
import ConsistencyReviewProgress from "../components/ConsistencyReviewProgress";
import RunPanel from "../workspace/components/RunPanel";
import { deriveRunPanelState } from "../workspace/runPanelModel";
import { mintRunConfirmation } from "../workspace/runConfirmation";
import { Breadcrumb } from "../shell";
import { useShellAnnouncementOnChange } from "../shell/announcementContext";
import { parentRoute } from "../routes";
import { getStructuredSnapshot } from "../../word/documentReader";
import { loadState, type PersistedState } from "../../core/state/persistence";
import { grantFeatureConsent, registerFeatureWork } from "../settings/aiConsentActions";
import {
  decisionModelFromState,
  decisionProviderFromState,
  generalModelFromState,
  generalProviderFromState,
  generalProviderNameFromState,
  isGeneralRoleConfigured,
} from "../settings/providerComposition";
import {
  CONSISTENCY_DEFAULT_MAX_ADJUDICATIONS,
  CONSISTENCY_DEFAULT_MAX_PER_SUBJECT,
  buildPreflight,
  createExtractionCache,
  runConsistencyReview,
  type ConsistencyPreflight,
  type ConsistencyProgress,
  type ConsistencyReport,
  type ExtractionCache,
} from "../../analysis/consistency";
import { buildConsistencyDocument } from "../../analysis/structure";
import { hashText } from "../../shared/utils/text";

export interface ConsistencyReviewProps {
  onBack: () => void;
  onOpenSettings: () => void;
  /**
   * The finished report, owned by the pane.
   *
   * The report lives above this page so that navigating away and back does not
   * discard a run the user paid for — a consistency review is slow, expensive
   * and consent-gated, and losing it on a tab change would be the worst possible
   * outcome of an ordinary navigation.
   *
   * It is *only* held above this page, never handed to another surface. The
   * results are read here and nowhere else, which is what keeps a model's
   * inter-document judgement out of the deterministic findings list.
   */
  result: ConsistencyReport | null;
  /** Receives a finished report, or null once it has been dismissed or revoked. */
  onResult: (report: ConsistencyReport | null) => void;
}

const CANCELLED_RUN_NOTICE =
  "Consistency run cancelled. Any results from it are partial and do not complete a review of the document.";
const CONSENT_REVOKED_NOTICE =
  "Substance consent was revoked in AI providers and features. The run was stopped and its cached document text was cleared.";

/** What the page measures locally before a Send: sizes, text and revision. */
interface RunDocument {
  /** Measured from the document that will be sent, for the Send label. */
  disclosure: ConsistencyPreflight;
  text: string;
  sections: string[];
  revision: string;
}

/**
 * The Substance page.
 *
 * One AI run panel replaces the old preflight checkbox: the persisted consent
 * is granted inline (and recorded through the single consent writer), the
 * local size read sends nothing, and only Send mints the transient run
 * confirmation that lets the engine extract claims. No UI path can start a run
 * whose extraction is skipped.
 */
export default function ConsistencyReview({
  onBack,
  onOpenSettings,
  result,
  onResult,
}: ConsistencyReviewProps): React.ReactNode {
  const [state, setState] = React.useState<PersistedState>(() => loadState());
  const [runDocument, setRunDocument] = React.useState<RunDocument | null>(null);
  const [progress, setProgress] = React.useState<ConsistencyProgress | null>(null);
  const [cancelled, setCancelled] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  const [extractionCache] = React.useState<ExtractionCache>(() => createExtractionCache());
  const documentIdentityRef = React.useRef<string | null>(null);
  /*
   * Monotonic run identity. A run that finishes after a newer run started is
   * superseded: its report must not overwrite the newer result, and its
   * progress or error must not alter the page either.
   */
  const runIdRef = React.useRef(0);
  const revokedRef = React.useRef(false);
  const onResultRef = React.useRef(onResult);
  onResultRef.current = onResult;

  // The settled cancellation/revocation notice is plain text with no alert role,
  // so the shell polite controller is the one place it is announced.
  useShellAnnouncementOnChange(notice);

  const consentGranted = state.settings.consistencyReviewConsent === true;
  const providerConfigured = isGeneralRoleConfigured(state);
  const providerName = generalProviderNameFromState(state);
  const modelName = generalModelFromState(state) ?? "";
  const consentEntry = state.settings.aiConsentRecord?.consistencyReview;
  const allowedAt = consentEntry?.action === "granted" ? consentEntry.at : undefined;

  const handleRevokedRef = React.useRef<() => void>(() => undefined);
  handleRevokedRef.current = () => {
    revokedRef.current = true;
    runIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    extractionCache.clear();
    setProgress(null);
    setRunDocument(null);
    setCancelled(false);
    setMessage(null);
    setState(loadState());
    setNotice(CONSENT_REVOKED_NOTICE);
    onResultRef.current(null);
  };

  React.useEffect(() => {
    const dispose = registerFeatureWork("consistencyReview", () => handleRevokedRef.current());
    return () => {
      dispose();
      abortRef.current?.abort();
      extractionCache.clear();
    };
  }, [extractionCache]);

  /*
   * Measure the document locally as soon as the run panel is actually ready to
   * send (consent on and a provider configured). This sends nothing and makes
   * no provider call; it only supplies the word count the Send label states.
   */
  React.useEffect(() => {
    if (!consentGranted || !providerConfigured || runDocument !== null || progress !== null) return;
    let active = true;
    void (async () => {
      try {
        const snapshot = await getStructuredSnapshot();
        if (!active) return;
        const identity = snapshot.documentId ?? snapshot.contentHash;
        if (documentIdentityRef.current !== null && documentIdentityRef.current !== identity) {
          extractionCache.clear();
        }
        documentIdentityRef.current = identity;
        const { text, sections, revision } = buildConsistencyDocument(snapshot);
        const disclosure = buildPreflight({
          text,
          maxPerSubject: CONSISTENCY_DEFAULT_MAX_PER_SUBJECT,
          maxAdjudications: CONSISTENCY_DEFAULT_MAX_ADJUDICATIONS,
          allowUnredacted: true,
        });
        setRunDocument({ disclosure, text, sections, revision });
      } catch (error: unknown) {
        if (active) setMessage(error instanceof Error ? error.message : String(error));
      }
    })();
    return () => {
      active = false;
    };
  }, [consentGranted, providerConfigured, extractionCache, runDocument, progress]);

  function allow(): void {
    const next = grantFeatureConsent("consistencyReview", "run-panel");
    revokedRef.current = false;
    setState(next);
    setMessage(null);
    setNotice(null);
  }

  function cancelRun(): void {
    abortRef.current?.abort();
    setCancelled(true);
  }

  /**
   * The one Send handler. It mints the run confirmation; no other caller does.
   * The request's `allowUnredacted` is derived from that confirmation, so a run
   * cannot reach the engine's skip-extraction branch from this UI.
   */
  async function send(): Promise<void> {
    const ready = runDocument;
    if (ready === null) return;
    const current = loadState();
    if (current.settings.consistencyReviewConsent !== true) {
      setMessage("Substance review needs its own consent in AI providers and features.");
      return;
    }
    if (!isGeneralRoleConfigured(current)) {
      setMessage("No AI provider is configured, so there is nothing to run the review.");
      return;
    }

    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    revokedRef.current = false;
    setCancelled(false);
    setMessage(null);
    setNotice(null);
    setProgress({ phase: "segmenting", fraction: 0, message: "Reading the document…" });

    try {
      const state = loadState();
      if (state.settings.consistencyReviewConsent !== true) {
        throw new Error("Substance review consent is required in AI providers and features.");
      }
      const providerName = generalProviderNameFromState(state);
      const modelName = generalModelFromState(state) ?? "";
      const confirmation = mintRunConfirmation({
        runId,
        revision: ready.revision,
        provider: providerName,
        model: modelName,
        scopeHash: hashText(ready.text),
      });
      const generalProvider = generalProviderFromState(state);
      const decisionProvider = decisionProviderFromState(state);
      const generalModel = generalModelFromState(state);
      const decisionModel = decisionModelFromState(state);
      const report = await runConsistencyReview(
        {
          consistencyConsent: true,
          document: { revision: ready.revision, text: ready.text, sections: ready.sections },
          model: generalModel ?? "",
          allowUnredacted: confirmation !== null,
        },
        {
          ...(generalProvider === undefined ? {} : { provider: generalProvider }),
          ...(decisionProvider === undefined ? {} : { decisionProvider }),
          decisionFallbackPolicy: state.settings.decisionFallbackPolicy,
          ...(generalModel === undefined ? {} : { generalModel }),
          ...(decisionModel === undefined ? {} : { decisionModel }),
          cache: extractionCache,
          signal: controller.signal,
          onProgress: (next) => {
            if (runIdRef.current === runId) setProgress(next);
          },
          currentRevision: async () => (await getStructuredSnapshot()).contentHash,
          isCurrent: () => runIdRef.current === runId,
        },
      );
      if (runIdRef.current !== runId) return;
      if (controller.signal.aborted) {
        setNotice(CANCELLED_RUN_NOTICE);
        return;
      }
      onResult(report);
      setRunDocument(null);
    } catch (error: unknown) {
      if (runIdRef.current !== runId) return;
      if (controller.signal.aborted) {
        setNotice(CANCELLED_RUN_NOTICE);
      } else {
        setMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (runIdRef.current === runId) {
        setProgress(null);
        abortRef.current = null;
      }
    }
  }

  const runPanel = deriveRunPanelState({
    consentGranted,
    providerConfigured,
    running: progress !== null,
    providerName,
    modelName,
    wordCount: runDocument?.disclosure.approximateWords ?? null,
    ...(allowedAt === undefined ? {} : { allowedAt }),
  });

  return (
    <div data-page="consistency">
      <Breadcrumb parent={parentRoute("consistency")} onBack={onBack} />
      <AiReviewSection
        runPanel={
          <RunPanel
            feature="consistencyReview"
            model={runPanel}
            onAllow={allow}
            onSend={() => void send()}
            onConnect={onOpenSettings}
            onManage={onOpenSettings}
            onCancel={cancelRun}
            progress={
              progress === null ? undefined : (
                <ConsistencyReviewProgress
                  progress={progress}
                  cancelled={cancelled}
                  onCancel={cancelRun}
                />
              )
            }
          />
        }
        result={result}
        message={message}
        notice={notice}
        onDismiss={() => onResult(null)}
      />
    </div>
  );
}
