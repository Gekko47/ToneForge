/**
 * The route/lens selection shell shared by both pane branches (Batch 17).
 *
 * It reads the one workspace context, so the store and the lifted reports are
 * the same objects whichever shell is mounted. One page serves all four routes,
 * so changing route changes the lens without remounting anything.
 */
import React from "react";
import FirstRunTips from "../components/FirstRunTips";
import type { TaskPaneDestination } from "../routes";
import { useWorkspaceContext } from "./WorkspaceStoreProvider";
import ReviewWorkspace, { type WorkspaceLens } from "./pages/ReviewWorkspace";
import type { ProfileAdoptionPatch } from "./presenters/styleGroupOptions";

export interface WorkspaceRouteProps {
  page: TaskPaneDestination;
  hasProfile: boolean;
  onNavigate: (destination: TaskPaneDestination) => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onUpdateProfile?: (patch: ProfileAdoptionPatch) => void | Promise<void>;
}

const LENS_ROUTES: Readonly<Record<WorkspaceLens, TaskPaneDestination>> = {
  all: "workspace",
  style: "review",
  tone: "tone",
  substance: "consistency",
};

function lensFor(page: TaskPaneDestination): WorkspaceLens {
  if (page === "review") return "style";
  if (page === "consistency") return "substance";
  if (page === "tone") return "tone";
  return "all";
}

export default function WorkspaceRoute({
  page,
  hasProfile,
  onNavigate,
  onOpenProfile,
  onOpenSettings,
  onUpdateProfile,
}: WorkspaceRouteProps): React.ReactNode {
  const context = useWorkspaceContext();
  return (
    <>
      {context.workspaceSummary?.sheetOpen === true ? null : <FirstRunTips />}
      <ReviewWorkspace
        store={context.store}
        consistencyResult={context.consistencyResult}
        onConsistencyResult={context.setConsistencyResult}
        toneResult={context.toneResult}
        onToneResult={context.setToneResult}
        lens={lensFor(page)}
        onLensChange={(lens) => onNavigate(LENS_ROUTES[lens])}
        styleScan={{
          scan: context.styleScan,
          setScan: context.setStyleScan,
          request: context.scanRequest,
        }}
        contentSignal={context.contentSignal}
        aiRun={context.aiRun}
        onAiRun={context.setAiRun}
        onSummary={context.setWorkspaceSummary}
        hasProfile={hasProfile}
        onOpenProfile={onOpenProfile}
        onOpenSettings={onOpenSettings}
        {...(onUpdateProfile === undefined ? {} : { onUpdateProfile })}
      />
    </>
  );
}
