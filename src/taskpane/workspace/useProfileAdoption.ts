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
import type { ToasterHandle } from "../components/common/useToast";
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
  readonly notify: ToasterHandle["notify"];
}

export interface ProfileAdoptionController {
  readonly adopt: (groupKey: string, patch: ProfileAdoptionPatch) => void;
  readonly dialog: ReactNode;
}

export function useProfileAdoption({
  onUpdateProfile,
  rescan,
  store,
  notify,
}: UseProfileAdoptionOptions): ProfileAdoptionController {
  const { confirm, dialog } = useConfirmDialog();
  const updateRef = useRef(onUpdateProfile);
  updateRef.current = onUpdateProfile;
  const rescanRef = useRef(rescan);
  rescanRef.current = rescan;

  const adopt = useCallback(
    (groupKey: string, patch: ProfileAdoptionPatch): void => {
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
          notify(message, "error");
          return;
        }
        notify(UPDATE_PROFILE_SUCCESS, "success");
        const next = await rescanRef.current();
        if (next === null) return;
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
    [confirm, notify, store],
  );

  return { adopt, dialog };
}
