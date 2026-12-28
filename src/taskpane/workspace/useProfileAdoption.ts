/**
 * Profile adoption controller for Style group decisions (Batch 26).
 *
 * Confirms, applies the injected profile patch through the single profile
 * update path, re-runs the Style family, and reports the outcome. It never
 * changes document text.
 */
import { useCallback, useRef, type ReactNode } from "react";
import type { DeterministicReviewReport } from "../../analysis/deterministic/contracts";
import { useConfirmDialog } from "../components/common";
import type { ReportOutcome } from "./outcome";
import type { ProfileAdoptionPatch } from "./presenters/styleGroupOptions";
import { groupRecheckStatus } from "./presenters/styleGroupItems";
import {
  UPDATE_PROFILE_CONFIRMATION_MESSAGE,
  UPDATE_PROFILE_CONFIRMATION_TITLE,
  UPDATE_PROFILE_FAILURE,
  UPDATE_PROFILE_SUCCESS,
} from "./presenters/styleGroupSummary";
import type { WorkspaceStore } from "./queueStore";

export interface UseProfileAdoptionOptions {
  readonly onUpdateProfile: ((patch: ProfileAdoptionPatch) => void | Promise<void>) | undefined;
  readonly rescan: () => Promise<DeterministicReviewReport | null>;
  readonly store: WorkspaceStore;
  readonly onOutcome: ReportOutcome;
}

/** `settled` closes a finding that Style did not make, and says what happens next. */
export type AdoptProfile = (
  groupKey: string,
  patch: ProfileAdoptionPatch,
  settled?: string,
) => void;

export interface ProfileAdoptionController {
  readonly adopt: AdoptProfile;
  readonly dialog: ReactNode;
}

export function useProfileAdoption({
  onUpdateProfile,
  rescan,
  store,
  onOutcome,
}: UseProfileAdoptionOptions): ProfileAdoptionController {
  const { confirm, dialog } = useConfirmDialog();
  const updateRef = useRef(onUpdateProfile);
  updateRef.current = onUpdateProfile;
  const outcomeRef = useRef(onOutcome);
  outcomeRef.current = onOutcome;
  const rescanRef = useRef(rescan);
  rescanRef.current = rescan;

  const adopt = useCallback(
    (groupKey: string, patch: ProfileAdoptionPatch, settled?: string): void => {
      void (async () => {
        const update = updateRef.current;
        if (update === undefined) return;
        const confirmed = await confirm({
          title: UPDATE_PROFILE_CONFIRMATION_TITLE,
          message: UPDATE_PROFILE_CONFIRMATION_MESSAGE,
          confirmLabel: "Update profile",
        });
        if (!confirmed) return;
        try {
          await update(patch);
        } catch (cause: unknown) {
          const message =
            cause instanceof Error && cause.message.trim().length > 0
              ? cause.message
              : UPDATE_PROFILE_FAILURE;
          outcomeRef.current({ key: groupKey, refused: true, text: message });
          return;
        }
        outcomeRef.current({ key: groupKey, text: UPDATE_PROFILE_SUCCESS });
        const next = await rescanRef.current();
        if (settled !== undefined) store.setStatus(groupKey, "acknowledged", settled);
        if (next === null || settled !== undefined) return;
        const checked = groupRecheckStatus(next, groupKey);
        store.setStatus(
          groupKey,
          checked.status,
          checked.status === "fixed"
            ? "Profile updated; the group is consistent."
            : "Profile updated; the group still has more than one form.",
        );
      })();
    },
    [confirm, store],
  );

  return { adopt, dialog };
}
