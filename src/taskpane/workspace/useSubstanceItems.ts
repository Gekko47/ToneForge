/** Put the lifted consistency report into the queue and act on its cards. */
import { useCallback, useEffect, useRef, useState } from "react";
import { groupConsistencyIssues, toFinding } from "../../analysis/consistency";
import type {
  ConsistencyIssue,
  ConsistencyReport,
} from "../../analysis/consistency/contracts/report";
import { goToFinding } from "../findingNavigation";
import { copyText } from "./copyText";
import { buildSubstanceItems, type StatementSide } from "./presenters/substanceItems";
import type { WorkspaceStore } from "./queueStore";
import type { ReviewItem } from "./reviewItem";
import type { ResolutionOption } from "./resolutions";
import { useSubstanceReplacement } from "./useSubstanceReplacement";
import { useValueAlignment } from "./useValueAlignment";
import { useSubstanceRecheck } from "./useSubstanceRecheck";

/** Move to one statement; the engine names no side, so the author's click does. */
async function goToStatement(issue: ConsistencyIssue, side: StatementSide): Promise<void> {
  const suggestedNodeId = issue.nodeIds[side === "left" ? 0 : 1];
  if (suggestedNodeId === undefined) return;
  await goToFinding(toFinding({ ...issue, suggestedNodeId }, () => crypto.randomUUID()));
}

export interface SubstanceQueue {
  dispatch: (item: ReviewItem, resolution: ResolutionOption) => void;
  panelFor: (key: string) => React.ReactNode;
}

export function useSubstanceItems(
  report: ConsistencyReport | null,
  store: WorkspaceStore,
  recheckWithAi?: () => void,
): SubstanceQueue {
  const { edited, run: recheckNow } = useSubstanceRecheck(report, store);
  const replacement = useSubstanceReplacement(store);
  const alignment = useValueAlignment(store);
  const openAlignment = alignment.open;
  // The caller's function is new on every render; the cards must not rebuild for it.
  const recheckWithAiRef = useRef(recheckWithAi);
  recheckWithAiRef.current = recheckWithAi;
  const canRecheckWithAi = recheckWithAi !== undefined;
  const [chosen, setChosen] = useState<Readonly<Record<string, StatementSide>>>({});
  const dispatchRef = useRef<SubstanceQueue["dispatch"]>(() => undefined);
  const openReplacement = replacement.open;

  useEffect(() => {
    if (report === null) {
      store.setItems("substance", []);
      return;
    }
    const presenter = buildSubstanceItems(groupConsistencyIssues(report.issues), {
      chosen: (group) => chosen[group.key] ?? null,
      chooseStatement: (group, side) => {
        const correct = side === "left" ? "A" : "B";
        const toFix = side === "left" ? "B" : "A";
        setChosen((current) => ({ ...current, [group.key]: side }));
        store.setStatus(
          group.key,
          "open",
          `Statement ${correct} is correct; fix Statement ${toFix}.`,
        );
      },
      investigate: (group) => {
        store.setStatus(group.key, "open", "Investigate the source before deciding.");
      },
      notConflict: (group) => {
        store.setStatus(group.key, "notAnIssue", "Not a conflict.");
      },
      edited: (group) => edited.has(group.key),
      ...(canRecheckWithAi ? { recheckWithAi: () => recheckWithAiRef.current?.() } : {}),
      recheck: (group) => recheckNow(group.issues[0]!, group.key),
      makeMatch: (group, keep) => {
        const lead = group.issues[0];
        if (lead !== undefined) openAlignment(group.key, lead, keep);
      },
      goTo: (group, side) => {
        const lead = group.issues[0];
        if (lead !== undefined) void goToStatement(lead, side);
      },
      replace: (group, side) => {
        const lead = group.issues[0];
        if (lead === undefined) return;
        const [excerpt, keep] =
          side === "left"
            ? [lead.evidence.left, lead.evidence.right]
            : [lead.evidence.right, lead.evidence.left];
        openReplacement(
          {
            key: group.key,
            excerpt,
            keep,
            ...(lead.suggestedText === undefined ? {} : { possibleWording: lead.suggestedText }),
          },
          () => goToStatement(lead, side),
        );
      },
      skip: (group) => {
        store.setStatus(group.key, "acknowledged");
      },
      copySummary: (_group, summary) => {
        void copyText(summary);
      },
    });
    dispatchRef.current = presenter.onResolution;
    store.setItems("substance", presenter.items);
  }, [report, store, chosen, edited, recheckNow, canRecheckWithAi, openReplacement, openAlignment]);

  const dispatch = useCallback<SubstanceQueue["dispatch"]>((item, resolution) => {
    dispatchRef.current(item, resolution);
  }, []);

  const panelFor = (key: string): React.ReactNode =>
    alignment.panelFor(key) ?? replacement.panelFor(key);

  return { dispatch, panelFor };
}
