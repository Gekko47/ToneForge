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

/** Input to the marker mapper for a style editor pane. */
export interface StyleHeaderInput {
  /** The active profile name, or null when no profile exists yet. */
  profileName: string | null;
  /** The active profile revision, or null when no profile exists yet. */
  profileRevision: number | null;
  /** Whether there are unsaved changes in the editor. */
  hasDraft: boolean;
}

/** Input to the marker mapper for a settings pane. */
export interface SettingsHeaderInput {
  /** Whether the required LLM provider is configured. */
  llmProviderConfigured: boolean;
  /** Whether the general LLM role binding exists. */
  generalRoleConfigured: boolean;
}

/** Input to the marker mapper for the Semantic Review pane. */
export interface SemanticReviewHeaderInput {
  /** The active semantic style name, or null when none exists. */
  styleName: string | null;
  /** The active semantic style revision, or null when none exists. */
  styleRevision: number | null;
  /** The characters currently held for review, or null when nothing is held. */
  selectionChars: number | null;
  /** Whether an LLM provider is configured. */
  providerConfigured: boolean;
}

/** Input to the marker mapper for a governance pane. */
export interface GovernanceHeaderInput {
  /** The active governance profile name, or null for the house default. */
  profileName: string | null;
  /** The policy revision, or null when nothing has been authored. */
  policyRevision: number | null;
  /** How many ranges the policy protects from change. */
  protectedRangeCount: number;
}

/** Derive header markers for the Semantic Review pane. */
export function semanticReviewHeaderMarkers(input: SemanticReviewHeaderInput): PaneMarker[] {
  const markers: PaneMarker[] = [];

  if (!input.providerConfigured) {
    markers.push({
      key: "provider",
      label: "Provider",
      value: "Required",
      tone: "warning",
      title: "Semantic Review needs a configured LLM provider.",
    });
  }

  markers.push({
    key: "style",
    label: "Semantic style",
    value:
      input.styleName === null
        ? "None yet"
        : input.styleRevision !== null
          ? `${input.styleName} · r${input.styleRevision}`
          : input.styleName,
    tone: "neutral",
    /* The title adds detail to the visible marker label, including empty state. */
    title:
      input.styleName === null
        ? "No semantic style profile exists yet."
        : `Semantic style profile: ${input.styleName}, revision ${input.styleRevision ?? "—"}.`,
  });

  markers.push({
    key: "selection",
    label: "Selection",
    value:
      input.selectionChars === null ? "Nothing selected" : `${input.selectionChars} characters`,
    tone: "neutral",
    title:
      input.selectionChars === null
        ? "Select text in Word, then read it here."
        : "Characters currently held for review.",
  });

  return markers;
}

/** Derive header markers for the Governance pane. */
export function governanceHeaderMarkers(input: GovernanceHeaderInput): PaneMarker[] {
  const markers: PaneMarker[] = [];

  markers.push({
    key: "policy",
    label: "Policy",
    value:
      input.profileName === null
        ? "House default"
        : input.policyRevision !== null
          ? `${input.profileName} · r${input.policyRevision}`
          : input.profileName,
    tone: "neutral",
    /* Adds context to the visible label, especially when the house default applies. */
    title:
      input.profileName === null
        ? "No authored policy; the house default applies."
        : `Governance policy: ${input.profileName}, revision ${input.policyRevision ?? "—"}.`,
  });

  if (input.protectedRangeCount > 0) {
    markers.push({
      key: "protected",
      label: "Protected",
      value: `${input.protectedRangeCount} range${input.protectedRangeCount === 1 ? "" : "s"}`,
      tone: "neutral",
      title: "Ranges the policy keeps out of the deterministic scan.",
    });
  }

  return markers;
}

/**
 * Derive header markers for a style editor pane.
 *
 * A style editor's header is simpler than a review header: the profile name
 * and revision are the primary metadata, and a draft indicator is the only
 * status signal.
 */
export function styleHeaderMarkers(input: StyleHeaderInput): PaneMarker[] {
  const markers: PaneMarker[] = [];

  if (input.hasDraft) {
    markers.push({
      key: "draft",
      label: "Changes",
      value: "Unsaved",
      tone: "warning",
      title: "The profile has unsaved changes.",
    });
  }

  if (input.profileName !== null) {
    markers.push({
      key: "profile",
      label: "Profile",
      value:
        input.profileRevision !== null
          ? `${input.profileName} · r${input.profileRevision}`
          : input.profileName,
      tone: "neutral",
      /*
       * Present in every state, not only when a revision exists: the label
       * hides below 370px, and a bare profile name says nothing about which
       * revision of it is in force.
       */
      title: `Style profile: ${input.profileName}, revision ${input.profileRevision ?? "—"}.`,
    });
  }

  return markers;
}

/**
 * Derive header markers for a settings pane.
 *
 * Settings headers are minimal: a warning marker only when required
 * configuration is missing or invalid. A green "configured" marker is
 * deliberately omitted — it would add noise to a utility pane.
 */
export function settingsHeaderMarkers(input: SettingsHeaderInput): PaneMarker[] {
  const markers: PaneMarker[] = [];

  if (!input.llmProviderConfigured) {
    markers.push({
      key: "llm-missing",
      label: "Provider",
      value: "Required",
      tone: "warning",
      title: "Semantic and Consistency Review need a configured LLM provider.",
    });
  }

  if (input.llmProviderConfigured && !input.generalRoleConfigured) {
    markers.push({
      key: "general-role-missing",
      label: "General role",
      value: "Not bound",
      tone: "neutral",
      title: "Connect a provider to enable semantic review.",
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
      value: host ? "Word unavailable" : "Scan error",
      tone: "danger",
      title: host
        ? "ToneForge cannot reach Word. The document has not changed."
        : "The last scan did not complete.",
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
