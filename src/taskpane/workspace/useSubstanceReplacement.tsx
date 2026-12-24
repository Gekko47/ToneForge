/** Own the one open replacement box on a Substance card. */
import React, { useCallback, useState } from "react";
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
  panelFor: (key: string) => React.ReactNode;
}

function semanticProfile(state: ReturnType<typeof loadState>) {
  const profile = selectActiveProfile(state, "semantic");
  return profile === null
    ? undefined
    : { id: profile.id, revision: profile.revision, semantic: profile.semantic };
}

export function useSubstanceReplacement(store: WorkspaceStore): SubstanceReplacement {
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

  function panelFor(key: string): React.ReactNode {
    if (failure?.key === key) return <p role="alert">{failure.reason}</p>;
    if (current === null || current.key !== key) return null;
    const { target, keep, possibleWording } = current;
    return (
      <ReplacementPanel
        key={key}
        original={target.original}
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
