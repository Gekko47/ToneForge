/** Own the one open replacement box and wire it to the wording service. */
import React, { useCallback, useState } from "react";
import type { ToneIssue } from "../../analysis/tone/contracts/issue";
import ReplacementPanel from "./components/ReplacementPanel";
import type { WorkspaceStore } from "./queueStore";
import {
  applyAuthorReplacement,
  checkAuthorReplacement,
  readReplacementTarget,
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

export function useToneReplacement(store: WorkspaceStore): ToneReplacement {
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
        onApply={async (replacement) => {
          const outcome = await applyAuthorReplacement({ target, replacement });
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
