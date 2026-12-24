/**
 * Severity and confidence of a departure (R §5.4). Linguistic distance alone
 * never raises severity, and nothing above low stands without adjudication.
 */
import type { ToneDimensionId } from "../contracts/dimensions";
import type { ConfidenceLabel } from "../contracts/observation";
import type { ToneSeverity } from "../contracts/issue";

export type AdjudicationOutcome = "confirmed" | "downgraded" | "not_run";

const HIGH_IMPACT: ReadonlySet<ToneDimensionId> = new Set(["T5", "T6", "T7", "T8", "T9", "T16"]);
const MEDIUM_IMPACT: ReadonlySet<ToneDimensionId> = new Set(["T1", "T2", "T4", "T14"]);

export const SEVERITY_RANK: Readonly<Record<ToneSeverity, number>> = {
  informational: 0,
  low: 1,
  medium: 2,
  high: 3,
};

/** The most this dimension can reach once adjudication confirms it. */
export function potentialSeverity(dimension: ToneDimensionId): ToneSeverity {
  if (HIGH_IMPACT.has(dimension)) return "high";
  return MEDIUM_IMPACT.has(dimension) ? "medium" : "low";
}

export function severityFor(
  dimension: ToneDimensionId,
  expected: boolean,
  adjudication: AdjudicationOutcome,
): ToneSeverity {
  if (expected) return "informational";
  if (adjudication === "not_run") return "low";
  const potential = potentialSeverity(dimension);
  if (adjudication === "confirmed") return potential;
  if (potential === "high") return "medium";
  return potential === "medium" ? "low" : "informational";
}

export function confidenceForDeparture(input: {
  readonly origins: readonly string[];
  readonly confidences: readonly ConfidenceLabel[];
  readonly segments: number;
}): ConfidenceLabel {
  if (input.origins.includes("hybrid") && input.confidences.includes("high")) return "high";
  if (input.origins.every((origin) => origin === "measured")) {
    if (input.confidences.includes("high")) return "high";
    return input.confidences.includes("moderate") ? "moderate" : "low";
  }
  return input.segments > 1 ? "moderate" : "low";
}
