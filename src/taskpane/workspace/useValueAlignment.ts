/** Prepare and apply *Change section 2 to 14 weeks* for the chosen value. */
import { useCallback, useRef, useState } from "react";
import type { ConsistencyIssue } from "../../analysis/consistency/contracts/report";
import { goToFinding } from "../findingNavigation";
import { toFinding } from "../../analysis/consistency";
import { messageOf, type ReportOutcome } from "./outcome";
import type { AlignmentState } from "./presenters/substanceOptions";
import { changedSentence } from "./presenters/styleGroupSummary";
import type { WorkspaceStore } from "./queueStore";
import {
  applyProposedValue,
  proposeValueAlignment,
  type ValueAlignmentProposal,
} from "./services/valueAlignmentService";

export interface ValueAlignment {
  states: Readonly<Record<string, AlignmentState>>;
  propose: (key: string, issue: ConsistencyIssue, keep: "left" | "right") => void;
  apply: (key: string) => void;
  forget: (key: string) => void;
}

export function useValueAlignment(
  store: WorkspaceStore,
  onOutcome: ReportOutcome | undefined,
): ValueAlignment {
  const [states, setStates] = useState<Readonly<Record<string, AlignmentState>>>({});
  const proposals = useRef(
    new Map<string, { proposal: ValueAlignmentProposal; issue: ConsistencyIssue }>(),
  );
  const outcomeRef = useRef(onOutcome);
  outcomeRef.current = onOutcome;
  const asked = useRef(new Map<string, number>());

  const forget = useCallback((key: string): void => {
    asked.current.set(key, (asked.current.get(key) ?? 0) + 1);
    proposals.current.delete(key);
    setStates((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }, []);

  const propose = useCallback<ValueAlignment["propose"]>((key, issue, keep) => {
    const turn = (asked.current.get(key) ?? 0) + 1;
    asked.current.set(key, turn);
    setStates((current) => ({ ...current, [key]: { status: "pending" } }));
    void proposeValueAlignment(issue, keep)
      .catch((error: unknown): ValueAlignmentProposal => ({
        ok: false,
        reason: messageOf(error, "The change could not be prepared."),
      }))
      .then((proposal) => {
        if (asked.current.get(key) !== turn) return;
        proposals.current.set(key, { proposal, issue });
        setStates((current) => ({
          ...current,
          [key]: proposal.ok
            ? {
                status: "ready",
                quote: proposal.quote,
                originalText: proposal.originalText,
                replacementText: proposal.replacementText,
                note: proposal.dependantsNote,
              }
            : { status: "refused", reason: proposal.reason },
        }));
      });
  }, []);

  const apply = useCallback(
    (key: string): void => {
      const held = proposals.current.get(key);
      if (held === undefined || !held.proposal.ok) return;
      const { proposal, issue } = held;
      const refuse = (text: string): void => outcomeRef.current?.({ key, refused: true, text });
      void applyProposedValue(proposal)
        .then((outcome) => {
          if (!outcome.applied) {
            refuse(outcome.refusal ?? "The change could not be applied.");
            return;
          }
          store.setStatus(key, "needsRecheck", "The value was changed to match.");
          forget(key);
          outcomeRef.current?.({
            key,
            text: changedSentence(1),
            view: () =>
              void goToFinding(
                toFinding({ ...issue, suggestedNodeId: issue.nodeIds[0] }, () =>
                  crypto.randomUUID(),
                ),
              ),
          });
        })
        .catch((error: unknown) => refuse(messageOf(error, "The change could not be applied.")));
    },
    [store, forget],
  );

  return { states, propose, apply, forget };
}
