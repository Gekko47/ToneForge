/** Put the tone result into the workspace queue and dispatch its resolutions. */
import { useEffect, useMemo, useRef } from "react";
import { toToneFindings } from "../../analysis/tone/bridge";
import type { ToneIssue } from "../../analysis/tone/contracts/issue";
import { buildToneView, type ToneView } from "../../analysis/tone/presentation/viewModel";
import { goToFinding } from "../findingNavigation";
import { buildToneItems } from "./presenters/toneItems";
import { DISMISSED, SKIPPED, type ReportOutcome } from "./outcome";
import type { WorkspaceStore } from "./queueStore";
import type { ResolutionOption } from "./resolutions";
import type { ReviewItem } from "./reviewItem";
import type { ToneResult } from "./useWorkspaceShellState";

export interface ToneItemsState {
  view: ToneView | null;
  onResolution: (item: ReviewItem, resolution: ResolutionOption) => void;
}

export function useToneItems(
  /** Undefined when this surface does not host Tone: the queue is left alone. */
  result: ToneResult | null | undefined,
  store: WorkspaceStore,
  onReplace?: (issue: ToneIssue, goTo: () => Promise<void>) => void,
  onOutcome?: ReportOutcome,
): ToneItemsState {
  const outcomeRef = useRef(onOutcome);
  outcomeRef.current = onOutcome;
  const view = useMemo(() => (result ? buildToneView(result.report) : null), [result]);
  const dispatchRef = useRef<ToneItemsState["onResolution"]>(() => undefined);

  useEffect(() => {
    if (result === undefined) return;
    if (result === null || view === null) {
      store.clear("tone");
      return;
    }
    const goTo = async (issue: ToneIssue): Promise<void> => {
      const { findings } = toToneFindings(
        { ...result.report, issues: [issue] },
        { fullText: result.fullText, blocks: result.blocks, identity: () => crypto.randomUUID() },
      );
      const [finding] = findings;
      if (finding !== undefined) await goToFinding(finding);
    };
    const presenter = buildToneItems(view, {
      fixMyself: (issue) => void goTo(issue),
      ...(onReplace === undefined
        ? {}
        : { replace: (issue: ToneIssue) => onReplace(issue, () => goTo(issue)) }),
      goTo: (issue, passage) =>
        void goTo(passage === 0 ? issue : { ...issue, evidence: issue.comparisonEvidence }),
      skip: (issue) => {
        store.setStatus(issue.id, "acknowledged");
        outcomeRef.current?.({ key: issue.id, text: SKIPPED, undo: true });
      },
      notIssue: (issue) => {
        store.setStatus(issue.id, "notAnIssue", "Intended.");
        outcomeRef.current?.({ key: issue.id, text: DISMISSED, undo: true });
      },
    });
    dispatchRef.current = presenter.onResolution;
    store.setItems("tone", presenter.items);
  }, [result, view, store, onReplace]);

  return { view, onResolution: (item, resolution) => dispatchRef.current(item, resolution) };
}
