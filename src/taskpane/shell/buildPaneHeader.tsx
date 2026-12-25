/** The pane header for each destination (ADR-0138), from state the pane holds. */
import React from "react";
import { Button } from "@fluentui/react-components";
import type { PersistedState } from "../../core/state/persistence";
import { hostReadinessMessage } from "../settings/applyReadiness";
import type { SetupStatus } from "../setupStatus";
import { routeLabel, type TaskPaneDestination } from "../routes";
import { toneForgeIcons } from "../theme/icons";
import type { WorkspaceSummary } from "../workspace/useWorkspaceShellState";
import { PaneHeader, type PaneHeaderProps } from "./PaneHeader";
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
    profileName: stored === undefined ? null : "Authored policy",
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
  onHome: () => void;
  governanceMarkers: readonly PaneMarker[];
  trackedEditingEnabled: boolean;
  selectionChars: number | null;
}

/**
 * Build the pane header for a destination (ADR-0138).
 *
 * One builder, called with state the pane already holds, so the header and
 * the page body cannot disagree: both read the same `observerStatus`,
 * `openSummary`, and profile. The title is `routeLabel(page)`, the same source
 * the drawer and the ribbon read, so the heading cannot drift from them.
 *
 * The switch is exhaustive over `TaskPaneDestination` on purpose: a new
 * destination must pick a header level here, which is how the routing invariant
 * (ADR-0102) stays true for the header too.
 */
export function buildPaneHeader(data: PaneHeaderData): React.ReactNode {
  const { page } = data;
  const title = routeLabel(page);
  const providerConfigured =
    data.setup.items.find((item) => item.id === "llmProvider")?.ready ?? false;

  switch (page) {
    case "landing": {
      const markers: PaneMarker[] = [
        {
          key: "deterministic",
          label: "Deterministic style",
          value:
            data.profile === null ? "None yet" : `${data.profile.name} · r${data.profile.revision}`,
          tone: "neutral",
          title: data.profile === null ? "No deterministic style profile exists yet." : undefined,
        },
        {
          key: "semantic",
          label: "Semantic style",
          value:
            data.semanticProfile === null
              ? "None yet"
              : `${data.semanticProfile.name} · r${data.semanticProfile.revision}`,
          tone: "neutral",
          title:
            data.semanticProfile === null ? "No semantic style profile exists yet." : undefined,
        },
      ];
      return (
        <PaneHeader
          title={title}
          status={{
            label: data.setup.complete ? "Ready" : "Incomplete",
            title: data.setup.complete
              ? "Setup complete: style, semantic style, and provider are ready."
              : "Setup incomplete: a style, semantic style, or provider is missing.",
          }}
          markers={markers}
        />
      );
    }
    case "semantic-review":
      return (
        <PaneHeader
          title={title}
          markers={semanticReviewHeaderMarkers({
            styleName: data.semanticProfile?.name ?? null,
            styleRevision: data.semanticProfile?.revision ?? null,
            selectionChars: data.selectionChars,
            providerConfigured,
          })}
        />
      );
    case "workspace":
    case "review":
    case "tone":
    case "consistency": {
      const HomeIcon = toneForgeIcons.home;
      return (
        <PaneHeader
          title={title}
          markers={workspaceHeaderMarkers(data.workspace)}
          actions={
            <Button
              appearance="subtle"
              icon={<HomeIcon />}
              aria-label="Back to Home"
              title="Back to Home"
              onClick={data.onHome}
            />
          }
        />
      );
    }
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
          status={{
            label: providerConfigured ? "Ready" : "Unavailable",
            title: providerConfigured
              ? "An AI provider is connected."
              : "No AI provider is connected. Semantic Review and the consistency check are unavailable.",
          }}
          warning={
            blocked === null
              ? null
              : { tone: "warning", title: "No provider connected", body: blocked }
          }
        />
      );
    }
    case "general-settings": {
      const blockedProfile =
        data.setup.items.find((item) => item.id === "deterministicProfile")?.blocked ?? null;
      const warning: PaneHeaderProps["warning"] = !data.trackedEditingEnabled
        ? {
            tone: "warning",
            title: "Tracked editing is off",
            body: hostReadinessMessage({
              trackedEditingEnabled: false,
              capabilities: null,
            }).message,
          }
        : blockedProfile === null
          ? null
          : { tone: "warning", title: "No deterministic style profile", body: blockedProfile };
      return (
        <PaneHeader
          title={title}
          status={{
            label: data.setup.complete ? "Ready" : "Incomplete",
            title: data.setup.complete
              ? "Setup complete: style, semantic style, and provider are ready."
              : "Setup incomplete: a style, semantic style, or provider is missing.",
          }}
          warning={warning}
        />
      );
    }
    case "troubleshooting": {
      const openItems = data.setup.items.filter((item) => !item.ready);
      return (
        <PaneHeader
          title={title}
          status={{
            label: data.setup.complete ? "Complete" : "Incomplete",
            title: data.setup.complete
              ? "Every setup item is ready."
              : `${openItems.length} setup item${openItems.length === 1 ? "" : "s"} still to set up: ${openItems
                  .map((item) => item.label)
                  .join(", ")}.`,
          }}
          warning={
            openItems.length === 0
              ? null
              : {
                  tone: "warning",
                  title: "Setup is incomplete",
                  body: `${openItems.length} item${openItems.length === 1 ? "" : "s"} still to set up: ${openItems
                    .map((item) => item.label)
                    .join(", ")}.`,
                }
          }
        />
      );
    }
  }
}
