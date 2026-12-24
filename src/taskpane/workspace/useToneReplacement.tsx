/** Own the one open replacement box and wire it to the wording service. */
import React, { useCallback, useState } from "react";
import type { ToneIssue } from "../../analysis/tone/contracts/issue";
import { env } from "../../core/config/env";
import { loadState } from "../../core/state/persistence";
import { selectActiveProfile } from "../../core/state/profileSelectors";
import { grantFeatureConsent } from "../settings/aiConsentActions";
import {
  generalProviderNameFromState,
  generalRegistryFromState,
} from "../settings/providerComposition";
import { usePersistedState } from "../state/usePersistedState";
import ReplacementPanel from "./components/ReplacementPanel";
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
  panelFor: (key: string) => React.ReactNode;
}

/** The tone profile a suggestion is judged against, when there is one. */
function toneProfile(state: ReturnType<typeof loadState>) {
  const profile = selectActiveProfile(state, "semantic");
  return profile === null
    ? undefined
    : { id: profile.id, revision: profile.revision, semantic: profile.semantic };
}

export function useToneReplacement(store: WorkspaceStore): ToneReplacement {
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

  function panelFor(key: string): React.ReactNode {
    if (failure?.key === key) return <p role="alert">{failure.reason}</p>;
    if (current === null || current.issue.id !== key) return null;
    const { issue, target } = current;
    return (
      <ReplacementPanel
        key={key}
        original={target.original}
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
          });
          if (outcome.applied) {
            store.setStatus(key, "needsRecheck", "Your replacement was applied.");
          }
          return outcome;
        }}
        onClose={() => setCurrent(null)}
      />
    );
  }

  return { open, panelFor };
}
