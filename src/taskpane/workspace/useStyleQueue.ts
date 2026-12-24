/** Put the style report into the workspace queue and dispatch its resolutions. */
import { useEffect, useRef } from "react";
import type { useWorkspaceStyleReview } from "./useDocumentOnlyReview";
import { goToFinding } from "../findingNavigation";
import { occurrenceKey } from "../occurrenceIdentity";
import { buildStyleItems } from "./presenters/styleItems";
import type { ProfileAdoptionPatch } from "./presenters/styleGroupOptions";
import type { WorkspaceStore } from "./queueStore";
import type { ResolutionOption } from "./resolutions";
import type { ReviewItem } from "./reviewItem";
import { occurrenceTargetFinding } from "./styleGroupTargets";

export interface StyleQueueOptions {
  report: ReturnType<typeof useWorkspaceStyleReview>["report"];
  store: WorkspaceStore;
  apply: (groupKey: string, optionId: string) => Promise<void>;
  adoptProfile: (groupKey: string, patch: ProfileAdoptionPatch) => void;
  canUpdateProfile: boolean;
  onNext: (key: string) => void;
}

export function useStyleQueue({
  report,
  store,
  apply,
  adoptProfile,
  canUpdateProfile,
  onNext,
}: StyleQueueOptions): (item: ReviewItem, resolution: ResolutionOption) => void {
  const dispatchRef = useRef<(item: ReviewItem, resolution: ResolutionOption) => void>(
    () => undefined,
  );
  const onNextRef = useRef(onNext);
  onNextRef.current = onNext;

  useEffect(() => {
    if (report === null) return;
    const presenter = buildStyleItems(report, {
      goTo: (finding) => {
        void goToFinding(finding);
      },
      skip: (finding) => {
        store.setStatus(occurrenceKey(finding), "acknowledged");
      },
      ignore: (finding) => {
        store.setStatus(occurrenceKey(finding), "notAnIssue");
      },
      applyChoice: (group, optionId) => {
        void apply(group.groupKey, optionId);
      },
      ...(canUpdateProfile
        ? {
            updateProfile: (group, patch) => {
              adoptProfile(group.groupKey, patch);
            },
          }
        : {}),
      goToOccurrence: (_group, occurrence) => {
        void goToFinding(occurrenceTargetFinding(occurrence));
      },
      skipGroup: (group) => {
        store.setStatus(group.groupKey, "acknowledged");
      },
      ignoreGroup: (group) => {
        store.setStatus(group.groupKey, "notAnIssue");
      },
      nextGroup: (group) => {
        const next = store.nextOpen(group.groupKey);
        if (next !== null) onNextRef.current(next);
      },
    });
    dispatchRef.current = presenter.onResolution;
    store.setItems("style", presenter.items);
  }, [report, store, apply, adoptProfile, canUpdateProfile]);

  return (item, resolution) => dispatchRef.current(item, resolution);
}
