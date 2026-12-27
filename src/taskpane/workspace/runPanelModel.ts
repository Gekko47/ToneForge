/**
 * Pure state machine for the one AI run panel (§3.4).
 *
 * Every state derives from the persisted feature flag, whether a provider is
 * configured, and whether a run is active. The primary control is always the
 * next real step: Allow, Connect, Send or Cancel — never a disabled box that
 * lets a run start and silently compare nothing.
 */
import { formatConsentDate } from "../settings/aiFeatureDisclosure";
import { providerLabel } from "../settings/settingsModel";

export type RunPanelPhase = "consent-off" | "no-provider" | "ready" | "running";
export type RunPanelPrimaryKind = "allow" | "connect" | "send" | "cancel";

export interface RunPanelInput {
  /** The persisted feature flag (`consistencyReviewConsent` today). */
  consentGranted: boolean;
  providerConfigured: boolean;
  running: boolean;
  providerName: string;
  modelName: string;
  /** Measured document word count, or null before the local size read. */
  wordCount: number | null;
  /** Notes that would be sent with the text. */
  notes?: number | undefined;
  /** ISO timestamp of the latest recorded grant, if one exists. */
  allowedAt?: string | undefined;
}

export interface RunPanelPrimary {
  kind: RunPanelPrimaryKind;
  label: string;
  disabled: boolean;
  disabledReason?: string | undefined;
}

export interface RunPanelModel {
  phase: RunPanelPhase;
  /** The inline Allow switch is offered while the persisted flag is off. */
  showAllow: boolean;
  allowLabel: string;
  /** "Allowed on 19 Dec 2026" or "Allowed (date not recorded)". */
  consentStatus: string | null;
  /** The status plus the " · Manage in Settings" suffix, for copy assertions. */
  consentLine: string | null;
  primary: RunPanelPrimary;
  destinationLine: string | null;
  disclosure: string;
  exclusions: string;
  durationLine: string;
}

const DISCLOSURE = "Exact text is sent, nothing is stored.";
const EXCLUSIONS = "Body text only: headers, footers, notes and comments are left out.";
const withNotes = (notes: number): string =>
  `Body text and ${notes} explanatory ${notes === 1 ? "note" : "notes"}: headers, footers, other notes and comments are left out.`;
const DURATION = "Duration depends on the provider.";

function formatWordCount(words: number): string {
  return words.toLocaleString("en-US");
}

function wordsLabel(words: number): string {
  return `${formatWordCount(words)} ${words === 1 ? "word" : "words"}`;
}

function consentStatusFor(consentGranted: boolean, allowedAt: string | undefined): string | null {
  if (!consentGranted) return null;
  const date = allowedAt === undefined ? "" : formatConsentDate(allowedAt);
  return date.length > 0 ? `Allowed on ${date}` : "Allowed (date not recorded)";
}

/** Derive every visible state of the run panel from its three gates and sizes. */
export function deriveRunPanelState(input: RunPanelInput): RunPanelModel {
  const consentStatus = consentStatusFor(input.consentGranted, input.allowedAt);
  const consentLine = consentStatus === null ? null : `${consentStatus} · Manage in Settings`;
  const active = input.consentGranted && input.providerConfigured;

  let phase: RunPanelPhase;
  let primary: RunPanelPrimary;
  if (input.running && active) {
    phase = "running";
    primary = { kind: "cancel", label: "Cancel review", disabled: false };
  } else if (!input.providerConfigured) {
    phase = "no-provider";
    primary = { kind: "connect", label: "Connect an AI provider", disabled: false };
  } else if (!input.consentGranted) {
    phase = "consent-off";
    primary = { kind: "allow", label: "Allow", disabled: false };
  } else {
    phase = "ready";
    primary =
      input.wordCount === null
        ? {
            kind: "send",
            label: "Send and review",
            disabled: true,
            disabledReason: "Measuring the document…",
          }
        : {
            kind: "send",
            label: `Send ${wordsLabel(input.wordCount)} and review`,
            disabled: false,
          };
  }

  const showDestination = phase === "ready" || phase === "running";
  const model = input.modelName.trim();
  const words = input.wordCount === null ? "" : ` · ${wordsLabel(input.wordCount)}`;
  const destinationLine = showDestination
    ? `To: ${providerLabel(input.providerName)}${model.length > 0 ? ` · ${model}` : ""}${words}`
    : null;

  return {
    phase,
    showAllow: !input.consentGranted,
    allowLabel: "Allow",
    consentStatus,
    consentLine,
    primary,
    destinationLine,
    disclosure: DISCLOSURE,
    exclusions: (input.notes ?? 0) > 0 ? withNotes(input.notes ?? 0) : EXCLUSIONS,
    durationLine: DURATION,
  };
}
