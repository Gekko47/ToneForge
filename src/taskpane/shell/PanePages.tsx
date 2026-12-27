/** Every page of the pane, drawn once for both shells: with a style profile and without. */
import React, { Suspense, lazy, useEffect } from "react";
import type { StyleProfile } from "../../core/domain/StyleProfile";
import { applyProfileAdoptionPatch } from "../../core/state/profileAdoption";
import { selectActiveProfile } from "../../core/state/profileSelectors";
import { isTrackedEditingEnabled } from "../../reformat";
import type { TaskpaneNavigation } from "../../shared/office/taskpaneNavigation";
import type { WordCapabilities } from "../../word/capabilityProbe";
import type { DocumentObserverStatus } from "../../word/documentObserver";
import DebuggingPanel from "../components/DebuggingPanel";
import { LoadingState } from "../components/common/LoadingState";
import { setupStatusFromState } from "../setupStatus";
import { usePersistedState } from "../state/usePersistedState";
import type { PageNavigation } from "../usePageNavigation";
import { useWorkspaceContext } from "../workspace/WorkspaceStoreProvider";
import { consistencyPanelSummary } from "../workspace/coverageNotes";
import AppHeader from "./AppHeader";
import { AppShell } from "./AppShell";
import { buildPaneHeader, governanceMarkersFromState } from "./buildPaneHeader";

const LlmSettings = lazy(() => import("../pages/LlmSettings"));
const GeneralSettings = lazy(() => import("../pages/GeneralSettings"));
const DeterministicStyle = lazy(() => import("../pages/DeterministicStyle"));
const GovernancePolicy = lazy(() => import("../pages/GovernancePolicy"));
const SemanticReview = lazy(() => import("../pages/SemanticReview"));
const SemanticStyle = lazy(() => import("../pages/SemanticStyle"));
const WorkspaceRoute = lazy(() => import("../workspace/WorkspaceRoute"));

export interface PanePagesProps {
  navigation: PageNavigation;
  profile: StyleProfile | null;
  arrival: TaskpaneNavigation | null;
  /** When the profile page last saved, kept while the shells swap. */
  profileSavedAt: string | null;
  onProfileSaved: (at: string | null) => void;
  /** What only the shell that watches the document knows. */
  capabilities?: WordCapabilities | null;
  status?: DocumentObserverStatus | null;
  acceptBlocker?: string | null;
}

export default function PanePages({
  navigation,
  profile,
  arrival,
  profileSavedAt,
  onProfileSaved,
  capabilities = null,
  status = null,
  acceptBlocker = null,
}: PanePagesProps): React.ReactNode {
  const { page, navigate, parent, goToParent } = navigation;
  const persisted = usePersistedState();
  const {
    consistencyResult,
    semanticReviewStatus,
    setSemanticReviewStatus,
    semanticSession,
    setSemanticSession,
    workspaceSummary,
  } = useWorkspaceContext();
  const semanticProfile = selectActiveProfile(persisted, "semantic");

  /*
   * What Selection holds is only true while it is open. Help is the exception: it is
   * where the user goes to find out why something there was refused.
   */
  useEffect(() => {
    if (page === "semantic-review" || page === "semantic-style" || page === "troubleshooting") {
      return;
    }
    setSemanticReviewStatus(null);
  }, [page, setSemanticReviewStatus]);

  const openSettings = (): void => navigate("llm-settings");

  function content(): React.ReactNode {
    switch (page) {
      case "llm-settings":
        return <LlmSettings />;
      case "general-settings":
        return <GeneralSettings />;
      case "profile":
        return (
          <DeterministicStyle
            capabilities={capabilities}
            savedAt={profileSavedAt}
            onSaved={onProfileSaved}
          />
        );
      case "governance-policy":
        return <GovernancePolicy onOpenProfile={() => navigate("profile")} />;
      case "semantic-style":
        return <SemanticStyle onOpenSettings={openSettings} />;
      case "semantic-review":
        // The session is held above the page, so leaving does not discard a paid review.
        return (
          <SemanticReview
            onOpenSettings={openSettings}
            onOpenSemanticStyle={() => navigate("semantic-style")}
            onReviewStatus={setSemanticReviewStatus}
            session={semanticSession}
            onSession={setSemanticSession}
            navigation={arrival}
          />
        );
      case "troubleshooting":
        // `null` means "not established"; a selection that was read and empty is `false`.
        return (
          <DebuggingPanel
            coverage={status?.coverage ?? null}
            acceptBlocker={acceptBlocker}
            consistency={consistencyPanelSummary(consistencyResult)}
            semanticSelectionCaptured={
              semanticReviewStatus === null ? null : semanticReviewStatus.heldChars !== null
            }
            semanticSelectionChars={semanticReviewStatus?.heldChars ?? null}
            semanticPreservationRefused={semanticReviewStatus?.preservationRefused ?? false}
            semanticFailureCode={semanticReviewStatus?.failureCode ?? null}
          />
        );
      default:
        return (
          <WorkspaceRoute
            page={page}
            hasProfile={profile !== null}
            onNavigate={navigate}
            onOpenProfile={() => navigate("profile")}
            onOpenSettings={openSettings}
            {...(profile === null
              ? {}
              : {
                  onUpdateProfile: (patch) => {
                    applyProfileAdoptionPatch(patch, new Date().toISOString());
                  },
                })}
          />
        );
    }
  }

  return (
    <AppShell
      back={{ parent, onBack: goToParent }}
      header={
        <AppHeader
          activePage={page}
          onNavigate={navigate}
          paneHeader={buildPaneHeader({
            page,
            setup: setupStatusFromState(persisted),
            profile,
            semanticProfile,
            workspace: workspaceSummary,
            onNavigate: navigate,
            governanceMarkers: governanceMarkersFromState(persisted),
            trackedEditingEnabled: isTrackedEditingEnabled(),
            selectionChars: semanticReviewStatus?.heldChars ?? null,
          })}
        />
      }
    >
      <Suspense fallback={<LoadingState label="Loading…" />}>{content()}</Suspense>
    </AppShell>
  );
}
