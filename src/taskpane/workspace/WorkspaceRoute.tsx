/**
 * The route/lens selection shell shared by both pane branches (Batch 17).
 *
 * It reads the one workspace context, so the store and the lifted consistency
 * report are the same objects whichever shell is mounted. It imports no engine
 * module: the page and the document-only view own their own controllers.
 */
import React from "react";
import type { TaskPaneDestination } from "../routes";
import { useWorkspaceContext } from "./WorkspaceStoreProvider";
import ReviewWorkspace, { type WorkspaceLens } from "./pages/ReviewWorkspace";
import ToneLens from "./pages/ToneLens";
import type { ProfileAdoptionPatch } from "./presenters/styleGroupOptions";

export interface WorkspaceRouteProps {
  page: TaskPaneDestination;
  hasProfile: boolean;
  onBack: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onUpdateProfile?: (patch: ProfileAdoptionPatch) => void | Promise<void>;
}

function lensFor(page: TaskPaneDestination): WorkspaceLens {
  if (page === "review") return "style";
  if (page === "consistency") return "substance";
  return "all";
}

export default function WorkspaceRoute({
  page,
  hasProfile,
  onBack,
  onOpenProfile,
  onOpenSettings,
  onUpdateProfile,
}: WorkspaceRouteProps): React.ReactNode {
  const { store, consistencyResult, setConsistencyResult, toneResult, setToneResult } =
    useWorkspaceContext();
  if (page === "tone") {
    return (
      <ToneLens
        store={store}
        result={toneResult}
        onResult={setToneResult}
        onBack={onBack}
        onOpenSettings={onOpenSettings}
      />
    );
  }
  return (
    <ReviewWorkspace
      store={store}
      consistencyResult={consistencyResult}
      onConsistencyResult={setConsistencyResult}
      lens={lensFor(page)}
      {...(page === "workspace" ? { toneResult, onToneResult: setToneResult } : {})}
      hasProfile={hasProfile}
      onBack={onBack}
      onOpenProfile={onOpenProfile}
      onOpenSettings={onOpenSettings}
      {...(onUpdateProfile === undefined ? {} : { onUpdateProfile })}
    />
  );
}
