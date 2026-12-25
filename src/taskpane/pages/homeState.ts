/**
 * Home command-centre state — pure computation from raw pane state.
 *
 * Home reads existing state only (plan §6, ADR-0132). It owns no storage and
 * starts no work. This module maps the raw state the caller already holds into
 * the card states the Home page renders, so the mapping is testable without a
 * host and the component stays a pure function of its props.
 *
 * The three card states follow spec §11.1–§11.3. The status vocabulary is the
 * one in [`STATUS_VOCABULARY`](../components/common/StatusBadge.ts:9); the tone
 * is the severity in spec §15.
 */

import type { DocumentObserverStatus } from "../../word/documentObserver";
import type { ConsistencyReport } from "../../analysis/consistency/contracts/report";
import type { SetupStatus } from "../setupStatus";
import type { StatusTone } from "../components/common/StatusBadge";
import type { TaskPaneDestination } from "../routes";
import type { WorkspaceSummary } from "../workspace/useWorkspaceShellState";

/** The raw state Home needs, all of which the caller already holds. */
export interface HomeState {
  setup: SetupStatus;
  /** Null when no deterministic profile exists, so no scan has run. */
  deterministic: DocumentObserverStatus | null;
  /** Null when the semantic page has never reported a selection. */
  semantic: { heldChars: number | null; preservationRefused: boolean } | null;
  /** Null when no consistency check has completed. */
  consistency: ConsistencyReport | null;
  activeDeterministicProfile: { name: string; revision: number } | null;
  activeSemanticProfile: { name: string; revision: number } | null;
  /** What the Review workspace holds, once it has been visited. */
  workspace?: WorkspaceSummary | null;
}

/** One card's rendered state. */
export interface HomeCardState {
  status: StatusTone;
  statusText: string;
  profileLabel?: string | undefined;
  metadata?: string | undefined;
  primaryAction: { label: string; disabled: boolean; destination?: TaskPaneDestination };
}

/** The computed card states plus the attention line, if any. */
export interface HomeCards {
  deterministic: HomeCardState;
  semantic: HomeCardState;
  consistency: HomeCardState;
  attention: string | null;
}

/**
 * Map the deterministic scan phase to a card state (spec §11.1).
 *
 * The phase is the observer's own account of what it did, so the card cannot
 * claim more than the scan did. `stale` is read alongside the phase because a
 * fresh scan of a changed document is still stale until the next run.
 */
function deterministicCard(
  status: DocumentObserverStatus | null,
  profile: { name: string; revision: number } | null,
): HomeCardState {
  /*
   * No profile at all is the empty state, and it now answers exactly as the
   * Semantic card does: one guidance line and one enabled way forward to the
   * page that creates the profile. It used to be a disabled "Run review" with no
   * destination and no line explaining why — a dead end directly above an
   * enabled "Choose style" on the card below it.
   */
  if (profile === null) {
    return {
      status: "neutral",
      statusText: "Unavailable",
      metadata: "No style profile yet",
      primaryAction: { label: "Choose style", disabled: false, destination: "profile" },
    };
  }

  const profileLabel = `${profile.name} r${profile.revision}`;

  /*
   * A profile exists but no scan has run yet, which is the ordinary first open.
   * This is the only branch where "Run review" is the right invitation, and it
   * is enabled: style selection is no longer what the card is asking for.
   */
  if (status === null) {
    return {
      status: "neutral",
      statusText: "Not checked",
      profileLabel,
      primaryAction: { label: "Run review", disabled: false, destination: "review" },
    };
  }

  const findings = status.findings.length;

  if (status.phase === "scanning") {
    return {
      status: "neutral",
      statusText: "In progress",
      profileLabel,
      primaryAction: { label: "View review", disabled: true, destination: "review" },
    };
  }
  if (status.phase === "stale" || status.stale) {
    return {
      status: "warning",
      statusText: "Stale",
      profileLabel,
      metadata: "Document changed since last review",
      primaryAction: { label: "Run again", disabled: false, destination: "review" },
    };
  }
  if (status.phase === "incomplete" || status.deterministicCoverage?.complete === false) {
    const truncated =
      status.deterministicCoverage?.blockers.some(
        (blocker) => blocker.cause === "truncatedAnalysisWindow",
      ) ?? false;
    return {
      status: "warning",
      statusText: "Incomplete",
      profileLabel,
      metadata: truncated
        ? "The analysis window was shorter than the document"
        : "Some requested document scope was not checked",
      primaryAction: { label: "View review", disabled: false, destination: "review" },
    };
  }
  if (status.phase === "failed") {
    return {
      status: "danger",
      statusText: "Error",
      profileLabel,
      metadata: "The last review could not be completed",
      primaryAction: { label: "Run review", disabled: false, destination: "review" },
    };
  }
  if (findings === 0) {
    return {
      status: "success",
      statusText: "Complete",
      profileLabel,
      metadata: "No style issues",
      primaryAction: { label: "View review", disabled: false, destination: "review" },
    };
  }
  return {
    status: "warning",
    statusText: "Needs review",
    profileLabel,
    metadata: `${findings} finding${findings === 1 ? "" : "s"}`,
    primaryAction: { label: "Continue review", disabled: false, destination: "review" },
  };
}

/**
 * Map the semantic selection state to a card state (spec §11.2).
 *
 * `heldChars` is the character count of the selection the semantic page
 * reported. `preservationRefused` means the proposal failed the preservation
 * check, so the user must review again before applying.
 */
function semanticCard(
  semantic: { heldChars: number | null; preservationRefused: boolean } | null,
  profile: { name: string; revision: number } | null,
): HomeCardState {
  if (profile === null) {
    return {
      status: "neutral",
      statusText: "Unavailable",
      metadata: "No tone profile yet",
      primaryAction: {
        label: "Create tone profile",
        disabled: false,
        destination: "semantic-style",
      },
    };
  }

  const profileLabel = `${profile.name} r${profile.revision}`;

  if (semantic === null || semantic.heldChars === null) {
    return {
      status: "neutral",
      statusText: "Not checked",
      profileLabel,
      metadata: "Select text in Word to review how it sounds.",
      primaryAction: {
        label: "Review selected text",
        disabled: false,
        destination: "semantic-review",
      },
    };
  }
  if (semantic.preservationRefused) {
    return {
      status: "warning",
      statusText: "Needs review",
      profileLabel,
      metadata: "Proposal failed the preservation check — review again before applying",
      primaryAction: { label: "Review again", disabled: false, destination: "semantic-review" },
    };
  }
  const chars = semantic.heldChars;
  return {
    status: "warning",
    statusText: "Needs review",
    profileLabel,
    metadata: `${chars} character${chars === 1 ? "" : "s"} selected`,
    primaryAction: {
      label: "Review selected text",
      disabled: false,
      destination: "semantic-review",
    },
  };
}

/**
 * Map the consistency report to a card state (spec §11.3).
 *
 * `null` means no check has completed. The report's own `issues` array is the
 * count, and `coverage.complete` says whether the run examined everything.
 */
function consistencyCard(report: ConsistencyReport | null): HomeCardState {
  if (report === null) {
    return {
      status: "neutral",
      statusText: "Not checked",
      metadata: "No substance review yet",
      primaryAction: {
        label: "Run Substance check",
        disabled: false,
        destination: "consistency",
      },
    };
  }

  const issues = report.issues.length;
  const lastChecked = formatTime(report.finishedAt);

  if (issues === 0) {
    return {
      status: "success",
      statusText: "Complete",
      metadata: `No inconsistencies · Last checked ${lastChecked}`,
      primaryAction: { label: "View Substance", disabled: false, destination: "consistency" },
    };
  }
  return {
    status: "warning",
    statusText: "Needs review",
    metadata: `${issues} unresolved issue${issues === 1 ? "" : "s"} · Last checked ${lastChecked}`,
    primaryAction: { label: "Review Substance", disabled: false, destination: "consistency" },
  };
}

/** A lens row's state taken from the workspace, so Home shows the same count. */
export function workspaceCard(
  card: HomeCardState,
  summary: WorkspaceSummary | null | undefined,
  lens: "style" | "tone" | "substance",
  label: string,
): HomeCardState {
  if (summary === null || summary === undefined || summary.finishedAt === null) return card;
  const open = summary.openByLens[lens];
  if (open === 0) {
    // Everything found has been dealt with; the report's own count is history.
    if (card.statusText !== "Needs review" || summary.stale) return card;
    return {
      status: "success",
      statusText: "Complete",
      ...(card.profileLabel === undefined ? {} : { profileLabel: card.profileLabel }),
      metadata: "No open findings",
      primaryAction: {
        label: `View ${label}`,
        disabled: false,
        destination: lens === "style" ? "review" : lens === "tone" ? "tone" : "consistency",
      },
    };
  }
  return {
    status: "warning",
    statusText: summary.stale ? "Stale" : "Needs review",
    ...(card.profileLabel === undefined ? {} : { profileLabel: card.profileLabel }),
    metadata: `${open} open finding${open === 1 ? "" : "s"}`,
    primaryAction: {
      label: `Review ${label}`,
      disabled: false,
      destination: lens === "style" ? "review" : lens === "tone" ? "tone" : "consistency",
    },
  };
}

/** Format an ISO timestamp as HH:MM for the card metadata. */
function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/**
 * Compute the three card states and the attention line from raw pane state.
 *
 * The attention line is the deterministic staleness, because that is the one
 * fact that means a previously-clean review is no longer true. It is a single
 * line, not a card, because it is a property of the last review rather than a
 * mode the user can start.
 */
export function computeHomeCards(state: HomeState): HomeCards {
  return {
    deterministic: deterministicCard(state.deterministic, state.activeDeterministicProfile),
    semantic: semanticCard(state.semantic, state.activeSemanticProfile),
    consistency: consistencyCard(state.consistency),
    attention: state.deterministic?.stale === true ? "Report changed since last review" : null,
  };
}
