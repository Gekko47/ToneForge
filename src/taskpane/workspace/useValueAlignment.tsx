/** Own the one open "Make this match" preview. */
import React, { useCallback, useState } from "react";
import type { ConsistencyIssue } from "../../analysis/consistency/contracts/report";
import AlignmentPreview from "./components/AlignmentPreview";
import type { WorkspaceStore } from "./queueStore";
import {
  applyProposedValue,
  proposeValueAlignment,
  type ValueAlignmentProposal,
} from "./services/valueAlignmentService";

export interface ValueAlignment {
  open: (key: string, issue: ConsistencyIssue, keep: "left" | "right") => void;
  panelFor: (key: string) => React.ReactNode;
}

export function useValueAlignment(store: WorkspaceStore): ValueAlignment {
  const [current, setCurrent] = useState<{
    key: string;
    proposal: ValueAlignmentProposal;
  } | null>(null);

  const open = useCallback<ValueAlignment["open"]>((key, issue, keep) => {
    setCurrent(null);
    void proposeValueAlignment(issue, keep)
      .catch((error: unknown): ValueAlignmentProposal => ({
        ok: false,
        reason: error instanceof Error ? error.message : String(error),
      }))
      .then((proposal) => setCurrent({ key, proposal }));
  }, []);

  function panelFor(key: string): React.ReactNode {
    if (current === null || current.key !== key) return null;
    const { proposal } = current;
    if (!proposal.ok) return <p role="alert">{proposal.reason}</p>;
    return (
      <AlignmentPreview
        key={key}
        preview={proposal.preview}
        note={proposal.dependantsNote}
        onApply={async () => {
          const outcome = await applyProposedValue(proposal);
          if (outcome.applied) {
            store.setStatus(key, "needsRecheck", "The value was changed to match.");
          }
          return outcome;
        }}
        onClose={() => setCurrent(null)}
      />
    );
  }

  return { open, panelFor };
}
