/** The pane header for each destination (ADR-0138), from state the pane holds. */
import React from "react";
import type { PersistedState } from "../../core/state/persistence";
import { hostReadinessMessage } from "../settings/applyReadiness";
import type { SetupStatus } from "../setupStatus";
import { placeLabel, type TaskPaneDestination } from "../routes";
import type { WorkspaceSummary } from "../workspace/useWorkspaceShellState";
import { PaneHeader } from "./PaneHeader";
import ProfileSlot from "./ProfileSlot";
import {
  governanceHeaderMarkers,
  semanticReviewHeaderMarkers,
  styleHeaderMarkers,
  workspaceHeaderMarkers,
  type PaneMarker,
} from "./headerMarkers";

/** The governance markers for the active stored policy, or the house default. */
export function governanceMarkersFromState(state: PersistedState): PaneMarker[] {
  const id = state.activeGovernanceProfileId;
  const stored = id === null ? undefined : state.governanceProfiles[id];
  return governanceHeaderMarkers({
    profileName: stored === undefined ? null : "Your settings",
    policyRevision: stored === undefined ? null : stored.version,
    protectedRangeCount: stored?.protection.userLockedRanges.length ?? 0,
  });
}

/** Everything the pane header reads, gathered from state the pane holds. */
interface PaneHeaderData {
  page: TaskPaneDestination;
  setup: SetupStatus;
  profile: { name: string; revision: number } | null;
  semanticProfile: { name: string; revision: number } | null;
  workspace: WorkspaceSummary | null;
  onNavigate: (destination: TaskPaneDestination) => void;
  governanceMarkers: readonly PaneMarker[];
  trackedEditingEnabled: boolean;
  selectionChars: number | null;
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
            selectionChars: data.selectionChars,
            providerConfigured,
          })}
          actions={
            <ProfileSlot
              name={data.semanticProfile?.name ?? null}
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
    case "profile":
      return (
        <PaneHeader
          title={title}
          markers={styleHeaderMarkers({
            profileName: data.profile?.name ?? null,
            profileRevision: data.profile?.revision ?? null,
            hasDraft: false,
          })}
        />
      );
    case "semantic-style":
      return (
        <PaneHeader
          title={title}
          markers={styleHeaderMarkers({
            profileName: data.semanticProfile?.name ?? null,
            profileRevision: data.semanticProfile?.revision ?? null,
            hasDraft: false,
          })}
        />
      );
    case "governance-policy":
      return <PaneHeader title={title} markers={data.governanceMarkers} />;
    case "llm-settings": {
      const blocked = data.setup.items.find((item) => item.id === "llmProvider")?.blocked ?? null;
      return (
        <PaneHeader
          title={title}
          {...(providerConfigured
            ? { status: { label: "Ready" as const, title: "An AI provider is connected." } }
            : {})}
          warning={
            blocked === null
              ? null
              : { tone: "warning", title: "No provider connected", body: blocked }
          }
        />
      );
    }
    case "general-settings":
      return (
        <PaneHeader
          title={title}
          warning={
            data.trackedEditingEnabled
              ? null
              : {
                  tone: "warning",
                  title: "Tracked editing is off",
                  body: hostReadinessMessage({ trackedEditingEnabled: false, capabilities: null })
                    .message,
                }
          }
        />
      );
    case "troubleshooting":
      return <PaneHeader title={title} />;
  }
}
