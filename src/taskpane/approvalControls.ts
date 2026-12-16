/**
 * Why a finding offers no automatic correction.
 *
 * Pure: no React, no Office, no storage, so every sentence is testable without a
 * host. The reason is quoted from the engine when it gave one, and otherwise
 * stated neutrally rather than blaming the host (C7, G7).
 */

import type { Finding } from "../core/domain/Finding";

/**
 * The sentence for a finding the user must correct manually, or `null` when the
 * finding carries a correction ToneForge can apply.
 *
 * Two neutral refusals, not one host-scoped sentence (C7, G7). The obstacle is
 * almost never the host: it is a semantic decision, an absent mapping, or the
 * absence of text.
 */
export function unapprovableReason(finding: Finding): string | null {
  if (finding.actionable === false) {
    return (
      finding.advisoryReason ?? "this finding is advisory and carries no correction to approve"
    );
  }
  const correctionReason = finding.deterministic?.correctionReason;
  if (finding.deterministic?.correctionAvailable === false) {
    return (
      correctionReason ?? "Detected, but ToneForge offers no safe correction for this property."
    );
  }
  return null;
}
