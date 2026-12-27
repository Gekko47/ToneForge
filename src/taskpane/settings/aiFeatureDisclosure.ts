import type { AiFeature } from "../../core/state/aiConsentRecord";

/**
 * One source for AI feature labels and disclosure copy (W1.4).
 *
 * Settings and the run panel both render this copy, so the wording cannot drift
 * between where consent is granted and where the permission is listed.
 */
export interface AiFeatureDescriptor {
  feature: AiFeature;
  flagKey:
    "semanticOptIn" | "consistencyReviewConsent" | "toneReviewConsent" | "earlierReviewConsent";
  title: string;
  switchLabel: string;
  disclosure: string;
  recordName: string;
}

export const AI_FEATURES: readonly AiFeatureDescriptor[] = [
  {
    feature: "semanticReview",
    flagKey: "semanticOptIn",
    title: "Selection",
    switchLabel: "Allow Selection",
    disclosure: "Selection sends only the text you select to your AI provider.",
    recordName: "Selection",
  },
  {
    feature: "consistencyReview",
    flagKey: "consistencyReviewConsent",
    title: "Substance",
    switchLabel: "Allow Substance",
    disclosure: "Substance sends the whole document to your AI provider.",
    recordName: "Substance",
  },
  {
    feature: "toneReview",
    flagKey: "toneReviewConsent",
    title: "Tone",
    switchLabel: "Allow Tone",
    disclosure:
      "Tone sends the document text in batches to your AI provider. Results are kept only until ToneForge closes.",
    recordName: "Tone",
  },
  {
    feature: "earlierReview",
    flagKey: "earlierReviewConsent",
    title: "Earlier report",
    switchLabel: "Allow comparing opinions",
    disclosure:
      "Opinions from your earlier report and this one are sent to your AI provider. Neither is saved.",
    recordName: "Comparing opinions",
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

/** "Tone — allowed from Full review on 19 Dec 2026" */
export function formatConsentRecordLine(
  feature: AiFeature,
  entry: { action: "granted" | "revoked"; at: string; via: "settings" | "run-panel" },
): string {
  const elapsed = formatConsentDate(entry.at);
  const source = entry.via === "run-panel" ? "Full review" : "Settings";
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
