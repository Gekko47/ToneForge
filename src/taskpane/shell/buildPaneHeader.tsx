/** The pane header for each destination (ADR-0138), from state the pane holds. */
import React from "react";
import type { SetupStatus } from "../setupStatus";
import { placeLabel, type TaskPaneDestination } from "../routes";
import type { WorkspaceSummary } from "../workspace/useWorkspaceShellState";
import { PaneHeader } from "./PaneHeader";
import ProfileSlot from "./ProfileSlot";
import { semanticReviewHeaderMarkers, workspaceHeaderMarkers } from "./headerMarkers";

/** Everything the pane header reads, gathered from state the pane holds. */
interface PaneHeaderData {
  page: TaskPaneDestination;
  setup: SetupStatus;
  profile: { name: string; revision: number } | null;
  semanticProfile: { name: string; revision: number } | null;
  workspace: WorkspaceSummary | null;
  onNavigate: (destination: TaskPaneDestination) => void;
}

/**
 * Build the pane header for a destination (ADR-0138).
 *
 * One builder, called with state the pane already holds, so the header and
 * the page body cannot disagree: both read the same `observerStatus`,
 * `openSummary`, and profile. The title is `placeLabel(page)`, the same source
 * the drawer and the ribbon read, so the heading cannot drift from them.
 *
 * The switch is exhaustive over `TaskPaneDestination` on purpose: a new
 * destination must pick a header level here, which is how the routing invariant
 * (ADR-0102) stays true for the header too.
 */
export function buildPaneHeader(data: PaneHeaderData): React.ReactNode {
  const { page } = data;
  const title = placeLabel(page);
  const providerConfigured =
    data.setup.items.find((item) => item.id === "llmProvider")?.ready ?? false;

  switch (page) {
    case "semantic-review":
      return (
        <PaneHeader
          title={title}
          markers={semanticReviewHeaderMarkers({
            providerConfigured,
          })}
          actions={
            <ProfileSlot
              // The one profile may hold style and no tone yet; it is still the one in use.
              name={data.semanticProfile?.name ?? data.profile?.name ?? null}
              onOpen={() => data.onNavigate("semantic-style")}
            />
          }
        />
      );
    case "workspace":
    case "review":
    case "tone":
    case "consistency":
      return (
        <PaneHeader
          title={title}
          markers={workspaceHeaderMarkers(data.workspace)}
          actions={
            <ProfileSlot
              name={data.profile?.name ?? null}
              onOpen={() => data.onNavigate("profile")}
            />
          }
        />
      );
    // The profile page's own picker names the profile.
    case "profile":
    case "semantic-style":
    case "governance-policy":
    case "llm-settings":
    case "general-settings":
    case "troubleshooting":
      return <PaneHeader title={title} />;
  }
}
