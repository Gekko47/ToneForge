/** Put the tone result into the workspace queue and dispatch its resolutions. */
import { useEffect, useMemo, useRef } from "react";
import type { Finding } from "../../core/domain/Finding";
import { toToneFindings } from "../../analysis/tone/bridge";
import type { LocalToneReport } from "../../analysis/tone/local/localTone";
import type { ToneIssue } from "../../analysis/tone/contracts/issue";
import { buildToneView, type ToneView } from "../../analysis/tone/presentation/viewModel";
import { goToFinding } from "../findingNavigation";
import { goToPassage } from "./goToPassage";
import type { Place } from "./place";
import { buildLocalToneItems } from "./presenters/localToneItems";
import { buildToneItems } from "./presenters/toneItems";
import { DISMISSED, SKIPPED, type ReportOutcome } from "./outcome";
import type { WorkspaceStore } from "./queueStore";
import type { ResolutionOption } from "./resolutions";
import { isLocalTone, type ReviewItem } from "./reviewItem";
import { placeAsFinding } from "./useLocalTone";
import type { ToneResult } from "./useWorkspaceShellState";

/** What this computer found, which is shown with or without an AI review. */
export interface LocalToneInput {
  readonly report: LocalToneReport | null;
  readonly place: Place | undefined;
}

const NO_LOCAL_TONE: LocalToneInput = { report: null, place: undefined };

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
  { report: local, place }: LocalToneInput = NO_LOCAL_TONE,
): ToneItemsState {
  const outcomeRef = useRef(onOutcome);
  outcomeRef.current = onOutcome;
  const view = useMemo(() => (result ? buildToneView(result.report) : null), [result]);
  const dispatchRef = useRef<ToneItemsState["onResolution"]>(() => undefined);

  useEffect(() => {
    if (result === undefined) return;
    const settle = (key: string, status: "acknowledged" | "notAnIssue"): void => {
      store.setStatus(key, status, ...(status === "notAnIssue" ? ["Intended."] : []));
      outcomeRef.current?.({
        key,
        text: status === "acknowledged" ? SKIPPED : DISMISSED,
        undo: true,
      });
    };
    const found = buildLocalToneItems(
      // The AI review compares the same measurements, with a second look at each.
      (local?.findings ?? []).filter(({ check }) => result === null || check !== "measured"),
      {
        goTo: (finding, at) =>
          void goToPassage(placeAsFinding(finding, at), finding.key, outcomeRef.current),
        skip: ({ key }) => settle(key, "acknowledged"),
        accept: ({ key }) => settle(key, "notAnIssue"),
        place,
      },
    );
    if (result === null || view === null) {
      dispatchRef.current = found.onResolution;
      store.clear("tone", isLocalTone);
      // Until the document has been read again, what was found before stands.
      if (local !== null) store.setItems("tone", found.items);
      return;
    }
    const targetOf = (issue: ToneIssue): Finding | undefined => {
      const { findings } = toToneFindings(
        { ...result.report, issues: [issue] },
        { fullText: result.fullText, blocks: result.blocks, identity: () => crypto.randomUUID() },
      );
      return findings[0];
    };
    const goTo = (issue: ToneIssue): void => {
      const target = targetOf(issue);
      if (target !== undefined) void goToPassage(target, issue.id, outcomeRef.current);
    };
    const select = async (issue: ToneIssue): Promise<void> => {
      const target = targetOf(issue);
      if (target !== undefined) await goToFinding(target);
    };
    const presenter = buildToneItems(view, {
      fixMyself: goTo,
      ...(onReplace === undefined
        ? {}
        : { replace: (issue: ToneIssue) => onReplace(issue, () => select(issue)) }),
      goTo: (issue, passage) =>
        goTo(passage === 0 ? issue : { ...issue, evidence: issue.comparisonEvidence }),
      skip: (issue) => settle(issue.id, "acknowledged"),
      notIssue: (issue) => settle(issue.id, "notAnIssue"),
    });
    dispatchRef.current = (item, resolution) =>
      (isLocalTone(item) ? found : presenter).onResolution(item, resolution);
    const kept = local === null ? store.getSnapshot().items.filter(isLocalTone) : found.items;
    store.setItems("tone", [...kept, ...presenter.items]);
  }, [result, view, store, onReplace, local, place]);

  return { view, onResolution: (item, resolution) => dispatchRef.current(item, resolution) };
}
