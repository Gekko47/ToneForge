/** Own the one open replacement box on a Substance card. */
import React, { useCallback, useState } from "react";
import { env } from "../../core/config/env";
import { loadState } from "../../core/state/persistence";
import { selectActiveProfile } from "../../core/state/profileSelectors";
import { activeProtection } from "../activeGovernance";
import { grantFeatureConsent } from "../settings/aiConsentActions";
import {
  generalProviderNameFromState,
  generalRegistryFromState,
} from "../settings/providerComposition";
import { usePersistedState } from "../state/usePersistedState";
import ReplacementFailure from "./components/ReplacementFailure";
import ReplacementView, { type ReplacementControls } from "./components/ReplacementView";
import { REPLACED, type ReportOutcome } from "./outcome";
import type { WorkspaceStore } from "./queueStore";
import {
  applyAuthorReplacement,
  checkPlainReplacement,
  readReplacementTarget,
  requestAlignedRewrite,
  type ReplacementTarget,
} from "./services/semanticService";

export interface SubstanceRewrite {
  readonly key: string;
  /** The statement being reworded. */
  readonly excerpt: string;
  /** The statement the author chose to keep. */
  readonly keep: string;
  readonly possibleWording?: string | undefined;
}

export interface SubstanceReplacement {
  open: (request: SubstanceRewrite, goTo: () => Promise<void>) => void;
  panelFor: (key: string, controls: ReplacementControls) => React.ReactNode;
  /** The item whose replacement view is open, if any. */
  openKey: string | null;
  close: () => void;
}

function semanticProfile(state: ReturnType<typeof loadState>) {
  const profile = selectActiveProfile(state, "semantic");
  return profile === null
    ? undefined
    : { id: profile.id, revision: profile.revision, semantic: profile.semantic };
}

export function useSubstanceReplacement(
  store: WorkspaceStore,
  onOutcome?: ReportOutcome,
): SubstanceReplacement {
  const persisted = usePersistedState();
  const [current, setCurrent] = useState<(SubstanceRewrite & { target: ReplacementTarget }) | null>(
    null,
  );
  const [failure, setFailure] = useState<{ key: string; reason: string } | null>(null);

  const open = useCallback((request: SubstanceRewrite, goTo: () => Promise<void>): void => {
    setFailure(null);
    setCurrent(null);
    void (async () => {
      try {
        await goTo();
        const result = await readReplacementTarget(request.excerpt);
        if (result.status === "ok") setCurrent({ ...request, target: result.target });
        else setFailure({ key: request.key, reason: result.reason });
      } catch (error: unknown) {
        const reason = error instanceof Error ? error.message : String(error);
        setFailure({ key: request.key, reason });
      }
    })();
  }, []);

  const close = useCallback((): void => {
    setCurrent(null);
    setFailure(null);
  }, []);

  function panelFor(key: string, controls: ReplacementControls): React.ReactNode {
    if (failure?.key === key) {
      return <ReplacementFailure reason={failure.reason} onBack={close} />;
    }
    if (current === null || current.key !== key) return null;
    const { target, keep, possibleWording } = current;
    return (
      <ReplacementView
        key={key}
        {...controls}
        original={target.original}
        why="This statement differs from the one you are keeping."
        possibleWording={possibleWording}
        onCheck={(replacement) => checkPlainReplacement({ original: target.original, replacement })}
        suggestion={{
          provider: generalProviderNameFromState(persisted),
          allowed: persisted.settings.semanticOptIn === true,
          onAllow: () => {
            grantFeatureConsent("semanticReview", "run-panel");
          },
          request: () => {
            const state = loadState();
            if (state.settings.semanticOptIn !== true) {
              return Promise.resolve({ text: null, message: "Allow suggestions first." });
            }
            return requestAlignedRewrite({
              target,
              alignment: { kind: "passage", label: "The statement to agree with", text: keep },
              profile: semanticProfile(state),
              registry: generalRegistryFromState(state),
              stageTimeoutMs: env.SEMANTIC_STAGE_TIMEOUT_MS,
              maxTokens: env.SEMANTIC_REVIEW_MAX_TOKENS,
            });
          },
        }}
        onApply={async (replacement, suggested) => {
          const outcome = await applyAuthorReplacement({
            target,
            replacement,
            source: suggested ? "ai" : "user",
            governance: activeProtection(),
          });
          if (outcome.applied) {
            store.setStatus(key, "fixed", "Your replacement was applied.");
            onOutcome?.({ key, text: REPLACED, wrote: true });
          }
          return outcome;
        }}
        onClose={close}
      />
    );
  }

  return { open, panelFor, close, openKey: current?.key ?? failure?.key ?? null };
}
