/**
 * The Tone run controller for the Tone lens (Batch 42 / W4.10).
 *
 * Measuring is local and sends nothing. Allow writes the persisted feature
 * flag through the one consent writer, and only Send mints the per-run
 * confirmation that lets the engine send document text. The result is handed to
 * the caller; the answer cache lives here and is cleared on revoke, document
 * switch and unmount.
 */
import { useEffect, useRef, useState } from "react";
import { buildStructure } from "../../analysis/structure";
import type { ToneReviewScope } from "../../analysis/tone/contracts/request";
import { TONE_MAX_CONCURRENCY } from "../../analysis/tone/constants";
import { createToneModelCache, type ToneModelCache } from "../../analysis/tone/model/cache";
import { buildTonePreflight, type TonePreflight } from "../../analysis/tone/preflight";
import { segmentStructure } from "../../analysis/tone/segment/segmenter";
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
import { grantFeatureConsent, registerFeatureWork } from "../settings/aiConsentActions";
import {
  generalModelFromState,
  generalProviderFromState,
  generalProviderNameFromState,
  isGeneralRoleConfigured,
} from "../settings/providerComposition";
import { usePersistedState } from "../state/usePersistedState";
import { changedBlockIds } from "./recheck/changedBlocks";
import { coordinateRecheck } from "./recheck/recheckCoordinator";
import type { SessionGrant } from "./recheck/sessionGrant";
import { mintRunConfirmation } from "./runConfirmation";
import { deriveRunPanelState, type RunPanelModel } from "./runPanelModel";
import { recheckToneReport } from "./services/recheckService";
import type { ToneResult } from "./useWorkspaceShellState";
import { structureInputFrom } from "./useWorkspaceStale";

export const TONE_REVOKED_NOTICE =
  "Tone consent was withdrawn in AI providers and features. The run was stopped and its results were cleared.";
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
  /** Re-run over the edited document; only changed passages are sent. */
  recheck: (previous: ToneResult) => void;
}

interface Measured {
  preflight: TonePreflight;
  words: number;
}

function measure(snapshot: Awaited<ReturnType<typeof getStructuredSnapshot>>): Measured {
  const segmentation = segmentStructure(buildStructure(structureInputFrom(snapshot)));
  return {
    preflight: buildTonePreflight(segmentation),
    words: segmentation.segments.reduce((total, segment) => total + segment.wordCount, 0),
  };
}

/** The tone profile to compare against, when the user has one. */
function profilePolicy() {
  const state = loadState();
  const profile = selectActiveProfile(state, "semantic");
  if (profile === null) return undefined;
  const record = selectActiveRecord(state, "semantic");
  const governance =
    (record === null ? null : selectGovernancePolicy(state, record.id)) ??
    createGovernanceProfile(profile);
  const policy = resolveResolvedPolicy(profile, governance);
  return { semantic: policy.semantic, editorial: policy.governance.editorial };
}

export function useWorkspaceToneRun(
  onResult: (result: ToneResult | null) => void,
  shownRevision: string | null,
): WorkspaceToneRun {
  const persisted = usePersistedState();
  const [measured, setMeasured] = useState<Measured | null>(null);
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
  const providerConfigured = isGeneralRoleConfigured(persisted);
  const providerName = generalProviderNameFromState(persisted);
  const modelName = generalModelFromState(persisted) ?? "";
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
        forgetOtherDocument(snapshot.documentId ?? snapshot.contentHash);
        setMeasured(measure(snapshot));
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

  async function send(previous?: ToneResult): Promise<void> {
    const state = loadState();
    if (state.settings.toneReviewConsent !== true) {
      setMessage("Tone review needs its own consent in AI providers and features.");
      return;
    }
    const provider = generalProviderFromState(state);
    if (provider === undefined) {
      setMessage("No AI provider is configured, so there is nothing to run the review.");
      return;
    }
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setMessage(null);
    setNotice(null);
    setProgress({ stage: "structure", done: 0, total: 1 });
    try {
      // Read again at Send so the run matches the document as it is now.
      const snapshot = await getStructuredSnapshot();
      if (runIdRef.current !== runId) return;
      forgetOtherDocument(snapshot.documentId ?? snapshot.contentHash);
      const document = structureInputFrom(snapshot);
      const revision = snapshot.contentHash;
      const model = generalModelFromState(state) ?? "";
      const confirmation = mintRunConfirmation({
        runId,
        revision,
        provider: generalProviderNameFromState(state),
        model,
        scopeHash: hashText(document.fullText),
      });
      const policy = profilePolicy();
      const request = {
        toneReviewConsent: true,
        allowUnredacted: confirmation !== null,
        scope,
        overlay: { profile: policy !== undefined },
      };
      const engine = {
        document,
        revision,
        provider: withScheduledProvider(
          provider,
          createProviderCallScheduler(TONE_MAX_CONCURRENCY),
        ),
        model,
        stageTimeoutMs: env.SEMANTIC_STAGE_TIMEOUT_MS,
        ...(policy === undefined ? {} : { resolvedPolicy: policy }),
        cache,
        signal: controller.signal,
        currentRevision: async () => (await getStructuredSnapshot()).contentHash,
        onProgress: (next: ToneProgress) => {
          if (runIdRef.current === runId) setProgress(next);
        },
      };
      const blocks = buildStructure(document).blocks;
      const identity = snapshot.documentId ?? snapshot.contentHash;
      const granted = {
        documentId: identity,
        provider: generalProviderNameFromState(state),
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
          return;
        }
        report = outcome.result.report;
        const fixed = outcome.result.fixedIssueIds.length;
        setNotice(
          `${fixed} difference${fixed === 1 ? "" : "s"} no longer appear after your edits.`,
        );
      }
      if (runIdRef.current !== runId) return;
      onResult({ report, fullText: document.fullText, blocks });
      if (controller.signal.aborted) setNotice(TONE_CANCELLED_NOTICE);
      else if (report.coverage.eligibleSegments === 0) setNotice(TONE_EMPTY_NOTICE);
    } catch (error: unknown) {
      if (runIdRef.current !== runId) return;
      if (controller.signal.aborted) setNotice(TONE_CANCELLED_NOTICE);
      else setMessage(error instanceof Error ? error.message : String(error));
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
  };
}
