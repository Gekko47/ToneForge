/**
 * Pure header-marker derivation (ADR-0138).
 *
 * The header surfaces pane-specific status markers — scan state, issue counts,
 * staleness, validation warnings — so the user can see at a glance whether the
 * page they are on is healthy. These markers are derived from pane state by
 * this pure mapper, keeping the `PaneHeader` component presentational and
 * testable without React.
 *
 * A marker is a small, labelled status pill with a tone. The mapper returns
 * them in a stable order (most severe first) so the header layout does not
 * shift between renders.
 */

import type { StatusTone } from "../components/common/StatusBadge";
import type { WorkspaceSummary } from "../workspace/useWorkspaceShellState";

/** The four severity tones a marker can carry (spec §15). */
export type MarkerTone = StatusTone;

/** A single status marker rendered in the header metadata row. */
export interface PaneMarker {
  /** Machine-readable key for tests and for React keys. */
  key: string;
  /** The reader's label, e.g. "Last scan". Omitted only where the value is self-describing. */
  label?: string | undefined;
  /** The value the marker carries, e.g. "Finance · r3" or "16:04". */
  value: string;
  /** A semantic tone when the value is itself a status (never colour-only, spec §15). */
  tone?: MarkerTone | undefined;
  /** Full value, shown on hover when `value` is truncated. */
  title?: string | undefined;
}

/** Input to the marker mapper for the Selection page. */
export interface SemanticReviewHeaderInput {
  /** Whether an LLM provider is configured. */
  providerConfigured: boolean;
}

/** Derive header markers for the Selection page. */
export function semanticReviewHeaderMarkers(input: SemanticReviewHeaderInput): PaneMarker[] {
  const markers: PaneMarker[] = [];

  if (!input.providerConfigured) {
    markers.push({
      key: "provider",
      label: "AI provider",
      value: "Not connected",
      tone: "warning",
      title: "Reviewing a selection needs an AI provider.",
    });
  }

  return markers;
}

/**
 * Derive header markers for the Review workspace: at most two, worst first.
 * The count is the list's own number, so the header cannot disagree with the
 * page; an open sheet keeps only the warnings.
 */
export function workspaceHeaderMarkers(summary: WorkspaceSummary | null): PaneMarker[] {
  if (summary === null) return [];
  const markers: PaneMarker[] = [];
  if (summary.error !== "none") {
    const host = summary.error === "host";
    markers.push({
      key: "error",
      value: host ? "Word unavailable" : "Check failed",
      tone: "danger",
      title: host
        ? "ToneForge cannot reach Word. The document has not changed."
        : "The last check did not finish.",
    });
  }
  if (summary.scanning || summary.running) {
    markers.push({
      key: "progress",
      value: "In progress",
      tone: "neutral",
      title: "The document is being reviewed.",
    });
  } else if (summary.stale) {
    markers.push({
      key: "stale",
      value: "Stale",
      tone: "warning",
      title: "The document has changed since the last review.",
    });
  }
  if (!summary.sheetOpen && summary.finishedAt !== null) {
    const value = `${summary.open} finding${summary.open === 1 ? "" : "s"}`;
    markers.push({ key: "open", label: "Open", value, title: `${value} open in the list.` });
  }
  return markers.slice(0, 2);
}
