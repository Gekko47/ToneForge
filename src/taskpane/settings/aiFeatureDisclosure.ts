import type { AiFeature } from "../../core/state/aiConsentRecord";

/**
 * One source for AI feature labels and disclosure copy (W1.4).
 *
 * Settings and the run panel both render this copy, so the wording cannot drift
 * between where consent is granted and where the permission is listed.
 */
export interface AiFeatureDescriptor {
  feature: AiFeature;
  flagKey: "semanticOptIn" | "consistencyReviewConsent" | "toneReviewConsent";
  title: string;
  switchLabel: string;
  disclosure: string;
  recordName: string;
}

export const AI_FEATURES: readonly AiFeatureDescriptor[] = [
  {
    feature: "semanticReview",
    flagKey: "semanticOptIn",
    title: "Selected-text review",
    switchLabel: "Allow semantic analysis",
    disclosure:
      "Selected-text review sends only the text you select to the configured AI provider.",
    recordName: "Selected-text review",
  },
  {
    feature: "consistencyReview",
    flagKey: "consistencyReviewConsent",
    title: "Substance",
    switchLabel: "Allow Consistency Review",
    disclosure:
      "Substance sends the whole document to a language model. This consent is separate from Selected-text review and Tone.",
    recordName: "Substance review",
  },
  {
    feature: "toneReview",
    flagKey: "toneReviewConsent",
    title: "Tone",
    switchLabel: "Allow Tone review",
    disclosure:
      "Tone sends eligible document text in batches to the configured AI provider. Results stay in memory for this session only.",
    recordName: "Tone review",
  },
];

export const AI_DATA_FLOW_HREF = "docs/privacy-security.md";

export function aiFeatureDescriptor(feature: AiFeature): AiFeatureDescriptor {
  return AI_FEATURES.find((descriptor) => descriptor.feature === feature) as AiFeatureDescriptor;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Format an ISO timestamp as `19 Dec 2026` (UTC, locale-independent). */
export function formatConsentDate(at: string): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "";
  const month = MONTHS[date.getUTCMonth()] ?? "";
  return `${date.getUTCDate()} ${month} ${date.getUTCFullYear()}`;
}

/** "Tone review — allowed from the Review panel on 19 Dec 2026" */
export function formatConsentRecordLine(
  feature: AiFeature,
  entry: { action: "granted" | "revoked"; at: string; via: "settings" | "run-panel" },
): string {
  const elapsed = formatConsentDate(entry.at);
  const source = entry.via === "run-panel" ? "the Review panel" : "Settings";
  const event =
    entry.action === "granted"
      ? `allowed from ${source}`
      : entry.via === "run-panel"
        ? `turned off from ${source}`
        : "turned off in Settings";
  return elapsed.length > 0
    ? `${aiFeatureDescriptor(feature).recordName} — ${event} on ${elapsed}`
    : `${aiFeatureDescriptor(feature).recordName} — ${event}`;
}
