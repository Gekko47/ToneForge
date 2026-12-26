/** Own the one open replacement box and wire it to the wording service. */
import React, { useCallback, useState } from "react";
import type { ToneIssue } from "../../analysis/tone/contracts/issue";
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
  checkAuthorReplacement,
  readReplacementTarget,
  requestSuggestedRewrite,
  type ReplacementTarget,
} from "./services/semanticService";

interface Open {
  issue: ToneIssue;
  target: ReplacementTarget;
}

export interface ToneReplacement {
  open: (issue: ToneIssue, goTo: () => Promise<void>) => void;
  panelFor: (key: string, controls: ReplacementControls) => React.ReactNode;
  /** The item whose replacement view is open, if any. */
  openKey: string | null;
  close: () => void;
}

/** The tone profile a suggestion is judged against, when there is one. */
function toneProfile(state: ReturnType<typeof loadState>) {
  const profile = selectActiveProfile(state, "semantic");
  return profile === null
    ? undefined
    : { id: profile.id, revision: profile.revision, semantic: profile.semantic };
}

export function useToneReplacement(
  store: WorkspaceStore,
  onOutcome?: ReportOutcome,
): ToneReplacement {
  const persisted = usePersistedState();
  const [current, setCurrent] = useState<Open | null>(null);
  const [failure, setFailure] = useState<{ key: string; reason: string } | null>(null);

  const open = useCallback((issue: ToneIssue, goTo: () => Promise<void>): void => {
    setFailure(null);
    setCurrent(null);
    void (async () => {
      try {
        await goTo();
        const result = await readReplacementTarget(issue.evidence[0]?.excerpt ?? "");
        if (result.status === "ok") setCurrent({ issue, target: result.target });
        else setFailure({ key: issue.id, reason: result.reason });
      } catch (error: unknown) {
        const reason = error instanceof Error ? error.message : String(error);
        setFailure({ key: issue.id, reason });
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
    if (current === null || current.issue.id !== key) return null;
    const { issue, target } = current;
    return (
      <ReplacementView
        key={key}
        {...controls}
        original={target.original}
        why={issue.presentation.description}
        onCheck={(replacement) =>
          checkAuthorReplacement({ original: target.original, replacement, issue })
        }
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
            return requestSuggestedRewrite({
              target,
              issue,
              profile: toneProfile(state),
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

  return { open, panelFor, close, openKey: current?.issue.id ?? failure?.key ?? null };
}
