/**
 * The Tone run controller for the Tone lens (Batch 42 / W4.10).
 *
 * Measuring is local and sends nothing. Allow writes the persisted feature
 * flag through the one consent writer, and only Send mints the per-run
 * confirmation that lets the engine send document text. The result is handed to
 * the caller; the answer cache lives here and is cleared on revoke, document
 * switch and unmount.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { buildStructure, type DocumentStructure } from "../../analysis/structure";
import type { ToneReport } from "../../analysis/tone/contracts/report";
import type { ToneReviewScope } from "../../analysis/tone/contracts/request";
import { TONE_MAX_CONCURRENCY } from "../../analysis/tone/constants";
import { createToneModelCache, type ToneModelCache } from "../../analysis/tone/model/cache";
import { buildTonePreflight, type TonePreflight } from "../../analysis/tone/preflight";
import { segmentStructure } from "../../analysis/tone/segment/segmenter";
import { sectionPurposes } from "./sectionPurposes";
import { runToneReview, type ToneProgress } from "../../analysis/tone/toneEngine";
import { env } from "../../core/config/env";
import { createGovernanceProfile } from "../../core/domain/GovernanceProfile";
import { resolveResolvedPolicy } from "../../core/domain/ResolvedPolicy";
import { loadState } from "../../core/state/persistence";
import {
  selectActiveProfile,
  selectActiveRecord,
  selectGovernancePolicy,
} from "../../core/state/profileSelectors";
import {
  createProviderCallScheduler,
  withScheduledProvider,
} from "../../shared/utils/providerCallScheduler";
import { hashText } from "../../shared/utils/text";
import { getStructuredSnapshot } from "../../word/documentReader";
import { openDocumentId } from "../../word/openDocument";
import { grantFeatureConsent, registerFeatureWork } from "../settings/aiConsentActions";
import { toneProviderFromState, toneRoleFromState } from "../settings/toneRole";
import { usePersistedState } from "../state/usePersistedState";
import { changedBlockIds } from "./recheck/changedBlocks";
import { coordinateRecheck } from "./recheck/recheckCoordinator";
import type { SessionGrant } from "./recheck/sessionGrant";
import { mintRunConfirmation } from "./runConfirmation";
import { followAbort, type RunExecution, type RunOutcome } from "./runExecution";
import { runFailure } from "./runFailure";
import { deriveRunPanelState, type RunPanelModel } from "./runPanelModel";
import { recheckToneReport } from "./services/recheckService";
import type { ToneResult } from "./useWorkspaceShellState";
import { structureInputFrom } from "./useWorkspaceStale";

export const TONE_REVOKED_NOTICE =
  "Tone consent was withdrawn in Settings, AI. The run was stopped and its results were cleared.";
export const TONE_CANCELLED_NOTICE =
  "Tone review cancelled. What is shown covers only part of the document.";
export const TONE_EMPTY_NOTICE =
  "There is not enough body text to review. Tone needs a few paragraphs of prose.";

export interface WorkspaceToneRun {
  runPanel: RunPanelModel;
  preflight: TonePreflight | null;
  scope: ToneReviewScope;
  setScope: (scope: ToneReviewScope) => void;
  progress: ToneProgress | null;
  message: string | null;
  notice: string | null;
  /** The document no longer matches the shown result. */
  stale: boolean;
  allow: () => void;
  send: () => void;
  cancel: () => void;
  /** Run as part of a combined Send; the outcome also reaches this hook's state. */
  run: (execution: RunExecution) => Promise<RunOutcome<ToneReport>>;
  words: number | null;
  /** End the session grant: the next re-check asks for Send again. */
  stopRechecks: () => void;
  /** Re-run over the edited document; only changed passages are sent. */
  recheck: (previous: ToneResult) => void;
}

interface Measured {
  preflight: TonePreflight;
  words: number;
}

function measure(structure: DocumentStructure): Measured {
  const segmentation = segmentStructure(structure);
  return {
    preflight: buildTonePreflight(segmentation),
    words: segmentation.segments.reduce((total, segment) => total + segment.wordCount, 0),
  };
}

/** The active tone profile resolved with its governance, when the user has one. */
export function activeTonePolicy() {
  const state = loadState();
  const profile = selectActiveProfile(state, "semantic");
  if (profile === null) return undefined;
  const record = selectActiveRecord(state);
  const governance =
    (record === null ? null : selectGovernancePolicy(state, record.id)) ??
    createGovernanceProfile(profile);
  return resolveResolvedPolicy(profile, governance);
}

function profilePolicy() {
  const policy = activeTonePolicy();
  return policy === undefined
    ? undefined
    : { semantic: policy.semantic, editorial: policy.governance.editorial };
}

export function useWorkspaceToneRun(
  onResult: (result: ToneResult | null) => void,
  shownRevision: string | null,
  /** The document as last read, so that the size shown follows each edit. */
  live: DocumentStructure | null = null,
): WorkspaceToneRun {
  const persisted = usePersistedState();
  const [atFirst, setMeasured] = useState<Measured | null>(null);
  const measured = useMemo(
    () => (atFirst === null || live === null ? atFirst : measure(live)),
    [atFirst, live],
  );
  const [chosenScope, setScope] = useState<ToneReviewScope | null>(null);
  const [progress, setProgress] = useState<ToneProgress | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cache] = useState<ToneModelCache>(() => createToneModelCache());
  const abortRef = useRef<AbortController | null>(null);
  const [stale, setStale] = useState(false);
  const grantRef = useRef<SessionGrant | null>(null);
  const identityRef = useRef<string | null>(null);
  const runIdRef = useRef(0);

  const consentGranted = persisted.settings.toneReviewConsent === true;
  const {
    configured: providerConfigured,
    providerName,
    model: modelName,
  } = toneRoleFromState(persisted);
  const consentEntry = persisted.settings.aiConsentRecord?.toneReview;
  const allowedAt = consentEntry?.action === "granted" ? consentEntry.at : undefined;
  const scope = chosenScope ?? measured?.preflight.defaultScope ?? "full";

  const revokedRef = useRef<() => void>(() => undefined);
  revokedRef.current = () => {
    runIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    cache.clear();
    grantRef.current = null;
    setProgress(null);
    setMeasured(null);
    setMessage(null);
    setNotice(TONE_REVOKED_NOTICE);
  };

  useEffect(() => {
    const dispose = registerFeatureWork("toneReview", () => revokedRef.current());
    return () => {
      dispose();
      runIdRef.current += 1;
      abortRef.current?.abort();
      cache.clear();
    };
  }, [cache]);

  function forgetOtherDocument(identity: string): void {
    if (identityRef.current !== null && identityRef.current !== identity) {
      cache.clear();
      onResult(null);
    }
    identityRef.current = identity;
  }

  /* Measure locally once the panel could send. No provider call. */
  useEffect(() => {
    if (!consentGranted || !providerConfigured || measured !== null || progress !== null) return;
    let active = true;
    void (async () => {
      try {
        const snapshot = await getStructuredSnapshot();
        if (!active) return;
        forgetOtherDocument(openDocumentId(snapshot));
        setMeasured(measure(buildStructure(structureInputFrom(snapshot))));
      } catch (error: unknown) {
        if (active) setMessage(error instanceof Error ? error.message : String(error));
      }
    })();
    return () => {
      active = false;
    };
  }, [consentGranted, providerConfigured, measured, progress]);

  /* A local read only: is the shown result still about this document? */
  useEffect(() => {
    setStale(false);
    if (shownRevision === null) return;
    let active = true;
    const check = (): void => {
      void getStructuredSnapshot()
        .then((snapshot) => {
          if (active) setStale(snapshot.contentHash !== shownRevision);
        })
        .catch(() => undefined);
    };
    check();
    window.addEventListener("focus", check);
    return () => {
      active = false;
      window.removeEventListener("focus", check);
    };
  }, [shownRevision]);

  async function send(
    previous?: ToneResult,
    execution?: RunExecution,
  ): Promise<RunOutcome<ToneReport>> {
    const refuse = (reason: string): RunOutcome<ToneReport> => {
      setMessage(reason);
      return { status: "failed", reason };
    };
    const state = loadState();
    if (state.settings.toneReviewConsent !== true) {
      return refuse("Tone review needs its own consent in Settings, AI.");
    }
    const provider = toneProviderFromState(state);
    if (provider === undefined) {
      return refuse("No AI provider is configured, so there is nothing to run the review.");
    }
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    followAbort(execution?.signal, controller);
    setMessage(null);
    setNotice(null);
    setProgress({ stage: "structure", done: 0, total: 1 });
    try {
      // Read again at Send so the run matches the document as it is now.
      const snapshot = execution?.snapshot ?? (await getStructuredSnapshot());
      if (runIdRef.current !== runId) return { status: "cancelled" };
      forgetOtherDocument(openDocumentId(snapshot));
      const document = structureInputFrom(snapshot);
      const revision = snapshot.contentHash;
      const { role, providerName: sentTo, model } = toneRoleFromState(state);
      const confirmation =
        execution?.confirmation ??
        mintRunConfirmation({
          engines: ["tone"],
          runId,
          revision,
          provider: sentTo,
          model,
          scopeHash: hashText(document.fullText),
        });
      const policy = profilePolicy();
      const request = {
        toneReviewConsent: true,
        allowUnredacted: confirmation.engines.includes("tone"),
        scope,
        overlay: { profile: policy !== undefined },
      };
      const engine = {
        document,
        revision,
        provider:
          execution?.providers[role === "general" ? "general" : "decision"] ??
          withScheduledProvider(provider, createProviderCallScheduler(TONE_MAX_CONCURRENCY)),
        model,
        stageTimeoutMs: env.SEMANTIC_STAGE_TIMEOUT_MS,
        ...(policy === undefined ? {} : { resolvedPolicy: policy }),
        cache,
        purposes: sectionPurposes(),
        signal: controller.signal,
        currentRevision: async () => (await getStructuredSnapshot()).contentHash,
        onProgress: (next: ToneProgress) => {
          if (runIdRef.current === runId) setProgress(next);
        },
      };
      const blocks = buildStructure(document).blocks;
      const identity = openDocumentId(snapshot);
      const granted = {
        documentId: identity,
        provider: sentTo,
        model,
      };
      let report;
      if (previous === undefined) {
        report = await runToneReview(request, engine);
        grantRef.current = granted;
      } else {
        const outcome = await coordinateRecheck({
          grant: grantRef.current,
          request: granted,
          consentGranted: true,
          run: () =>
            recheckToneReport(request, {
              ...engine,
              previous: previous.report,
              changedNodeIds: changedBlockIds(previous.blocks, blocks),
            }),
        });
        if (outcome.status === "needs-send") {
          setNotice(outcome.reason);
          return { status: "failed", reason: outcome.reason };
        }
        report = outcome.result.report;
        const fixed = outcome.result.fixedIssueIds.length;
        setNotice(
          `${fixed} difference${fixed === 1 ? "" : "s"} no longer appear after your edits.`,
        );
      }
      if (runIdRef.current !== runId) return { status: "cancelled" };
      onResult({ report, fullText: document.fullText, blocks });
      if (controller.signal.aborted) setNotice(TONE_CANCELLED_NOTICE);
      else if (report.coverage.eligibleSegments === 0) setNotice(TONE_EMPTY_NOTICE);
      return { status: "complete", report };
    } catch (error: unknown) {
      if (runIdRef.current !== runId) return { status: "cancelled" };
      if (controller.signal.aborted) {
        setNotice(TONE_CANCELLED_NOTICE);
        return { status: "cancelled" };
      }
      return refuse(runFailure(error));
    } finally {
      if (runIdRef.current === runId) {
        setProgress(null);
        setMeasured(null);
        abortRef.current = null;
      }
    }
  }

  return {
    runPanel: deriveRunPanelState({
      consentGranted,
      providerConfigured,
      running: progress !== null,
      providerName,
      modelName,
      wordCount: measured?.words ?? null,
      ...(allowedAt === undefined ? {} : { allowedAt }),
    }),
    preflight: measured?.preflight ?? null,
    scope,
    setScope,
    progress,
    message,
    notice,
    stale,
    allow: () => {
      grantFeatureConsent("toneReview", "run-panel");
      setMessage(null);
      setNotice(null);
    },
    send: () => {
      void send();
    },
    cancel: () => abortRef.current?.abort(),
    recheck: (previous) => {
      void send(previous);
    },
    run: (execution) => send(undefined, execution),
    words: measured?.words ?? null,
    stopRechecks: () => {
      grantRef.current = null;
    },
  };
}
