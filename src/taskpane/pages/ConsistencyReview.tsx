import React from "react";
import AiReviewSection, { type AiReviewStage } from "../components/AiReviewSection";
import { Breadcrumb } from "../shell";
import { useShellAnnouncementOnChange } from "../shell/announcementContext";
import { parentRoute } from "../routes";
import { getStructuredSnapshot } from "../../word/documentReader";
import { loadState } from "../../core/state/persistence";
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
  runConsistencyReview,
  type ConsistencyPreflight,
  type ConsistencyProgress,
  type ConsistencyReport,
} from "../../analysis/consistency";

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
  /** Receives a finished report, or null once it has been dismissed. */
  onResult: (report: ConsistencyReport | null) => void;
}

const CANCELLED_RUN_NOTICE =
  "Consistency run cancelled. Any results from it are partial and do not complete a review of the document.";

/** What the preflight is opened with: the document to be reviewed. */
interface Preflight {
  /** The measured disclosure, built once from the document that will be sent. */
  disclosure: ConsistencyPreflight;
  text: string;
  sections: string[];
  revision: string;
}

/**
 * The Consistency Review tab.
 *
 * This owns the run — the preflight, the progress, the cancellation, and the
 * abort handle — and nothing else. The report itself is deliberately not owned
 * here; see `result` above for why.
 *
 * The consent is checked twice, and both checks are load-bearing. The first
 * refuses before the document is read, so nothing is sent for a review the user
 * has not agreed to. The second refuses again at the moment of sending, because
 * consent can be withdrawn in Settings while the preflight is open, and the
 * engine's own gate is only the backstop for that.
 */
export default function ConsistencyReview({
  onBack,
  onOpenSettings,
  result,
  onResult,
}: ConsistencyReviewProps): React.ReactNode {
  const [preflight, setPreflight] = React.useState<Preflight | null>(null);
  const [progress, setProgress] = React.useState<ConsistencyProgress | null>(null);
  const [cancelled, setCancelled] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  // The settled cancellation notice is plain visible text with no alert role, so
  // the shell polite controller is what lets assistive technology hear it once.
  useShellAnnouncementOnChange(notice);
  /*
   * The per-run redaction opt-out (D13). Deliberately component state, not a
   * persisted setting: it is a decision about *this* run, and a stored "yes"
   * would silently send exact text on every later run. It resets to false on
   * every mount, so the default is always redaction.
   */
  const [allowUnredacted, setAllowUnredacted] = React.useState(false);
  const abortRef = React.useRef<AbortController | null>(null);
  /*
   * Monotonic run identity. A run that finishes after a newer run started is
   * superseded: its report must not overwrite the newer result, and its
   * progress or error must not alter the page either.
   */
  const runIdRef = React.useRef(0);

  React.useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const state = loadState();
  const settings = state.settings;
  const stage: AiReviewStage =
    progress !== null
      ? "running"
      : result !== null
        ? "results"
        : preflight !== null
          ? "preflight"
          : "idle";

  /**
   * Read the document and show what would be sent.
   *
   * Headings are carried into the run text as Markdown headings rather than
   * flattened into the body. `segmentDocument` reads section identity from those
   * markers, so flattening them leaves every statement unattributed: the
   * cross-section checks would have no section to reason about. `heading` is the
   * snapshot's own discriminator, not a guess at a style name.
   */
  async function openPreflight(): Promise<void> {
    onResult(null);
    setCancelled(false);
    setMessage(null);
    setNotice(null);
    setProgress(null);
    if (!loadState().settings.consistencyReviewConsent) {
      setMessage(
        "Cross-report consistency review needs its own consent in Settings. It is not covered by the other review permissions.",
      );
      return;
    }
    /*
     * Read inside the try, not before it. A host that rejects the read left an
     * unhandled rejection on the click handler, so the page said nothing at
     * all and looked as though the button were inert. `start()` already routes
     * a failure to `message`; the preflight needs the same.
     */
    try {
      const snapshot = await getStructuredSnapshot();
      const sections: string[] = [];
      const blocks = snapshot.nodes.map((node) => {
        const body = node.text ?? "";
        if (node.type !== "heading") return body;
        const title = body.trim();
        if (title.length === 0) return "";
        sections.push(title);
        return `## ${title}`;
      });
      const text = blocks.join("\n\n");
      setPreflight({
        // Measured from the document that will be sent, by the same splitter the
        // engine segments with, so the disclosure counts the reviewed document
        // and not a different one.
        disclosure: buildPreflight({
          text,
          maxPerSubject: CONSISTENCY_DEFAULT_MAX_PER_SUBJECT,
          maxAdjudications: CONSISTENCY_DEFAULT_MAX_ADJUDICATIONS,
          allowUnredacted,
        }),
        text,
        sections,
        // The document's content hash is the run's identity, not its length: an
        // edit that replaces a word with another of the same length leaves the
        // length identical, and a guard keyed on length would report such a run
        // as still current.
        revision: snapshot.contentHash,
      });
    } catch (error: unknown) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }

  /**
   * Run the review on exactly the document the preflight described.
   *
   * The preflight's text, never a fresh read: the disclosure counted this
   * document, so this is the document that was agreed to.
   */
  async function start(): Promise<void> {
    if (preflight === null) return;
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setCancelled(false);
    setMessage(null);
    setNotice(null);
    setProgress({ phase: "segmenting", fraction: 0, message: "Reading the document…" });
    try {
      const state = loadState();
      if (!state.settings.consistencyReviewConsent) {
        throw new Error("Cross-report consistency review consent is required in Settings.");
      }
      const { text, sections, revision } = preflight;
      /*
       * Two roles, two providers. The general role extracts claims and runs the
       * pre-model gates; the decision role adjudicates the resolver's unresolved
       * residue. They are resolved from the v15 role bindings, so a run can
       * extract with one model and adjudicate with another. The offline stub is
       * passed as no provider at all, so the engine reports a deterministic-only
       * run rather than pretending a model was consulted.
       */
      const generalProvider = generalProviderFromState(state);
      const decisionProvider = decisionProviderFromState(state);
      const generalModel = generalModelFromState(state);
      const decisionModel = decisionModelFromState(state);
      const report = await runConsistencyReview(
        {
          consistencyConsent: true,
          document: { revision, text, sections },
          model: generalModel ?? "",
          // The live toggle value, not the frozen disclosure snapshot: the user
          // may have toggled redaction off after the preflight opened, and the
          // run must honour their final choice.
          allowUnredacted,
        },
        {
          ...(generalProvider === undefined ? {} : { provider: generalProvider }),
          ...(decisionProvider === undefined ? {} : { decisionProvider }),
          decisionFallbackPolicy: state.settings.decisionFallbackPolicy,
          ...(generalModel === undefined ? {} : { generalModel }),
          ...(decisionModel === undefined ? {} : { decisionModel }),
          signal: controller.signal,
          onProgress: (next) => {
            if (runIdRef.current === runId) setProgress(next);
          },
          // The engine discards its own report if the document moved underneath
          // it; this re-reads the live document's identity to tell it the
          // document moved. Returning the value captured at the start would make
          // the guard answer "unchanged" to every edit, including a same-length
          // one, which is the edit it exists to catch.
          currentRevision: async () => (await getStructuredSnapshot()).contentHash,
          // A newer run in this page supersedes this one even when the document
          // itself did not change.
          isCurrent: () => runIdRef.current === runId,
        },
      );
      if (runIdRef.current !== runId) return;
      if (controller.signal.aborted) {
        setNotice(CANCELLED_RUN_NOTICE);
        return;
      }
      onResult(report);
      setPreflight(null);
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

  return (
    <div data-page="consistency">
      <Breadcrumb parent={parentRoute("consistency")} onBack={onBack} />
      <AiReviewSection
        stage={stage}
        // The same check Settings and the setup status use. Reading the base URL
        // directly called a provider configured whenever one was typed, even with
        // no key stored, and called it unconfigured when the key was brokered — so
        // the section refused a run the rest of the product considers possible.
        providerConfigured={isGeneralRoleConfigured(state)}
        hasConsent={settings.consistencyReviewConsent}
        providerName={generalProviderNameFromState(state)}
        preflight={
          preflight === null
            ? null
            : {
                wordCount: preflight.disclosure.approximateWords,
                statementCount: preflight.disclosure.statementCount,
                // Live state, so the checkbox reflects the user's current choice
                // rather than the value captured when the preflight opened.
                allowUnredacted,
              }
        }
        progress={progress}
        cancelled={cancelled}
        result={result}
        message={message}
        notice={notice}
        onOpenSettings={onOpenSettings}
        onStart={() => void openPreflight()}
        onConfirm={() => void start()}
        onCancel={() => {
          setPreflight(null);
          setMessage(null);
        }}
        onCancelRun={() => {
          abortRef.current?.abort();
          setCancelled(true);
        }}
        onDismiss={() => onResult(null)}
        onAllowUnredactedChange={setAllowUnredacted}
      />
    </div>
  );
}
