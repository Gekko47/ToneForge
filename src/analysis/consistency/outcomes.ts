/** What a gate or a derivation result means for the comparison it settles. */
import type { DOutcome } from "./contracts";

/**
 * Map a post-model gate override to its D-outcome.
 *
 * A gate rejection's override is the proven state, not an ambiguity.
 */
export function outcomeForGateOverride(
  overrideState: "consistent" | "conflict" | "not_comparable" | null,
): DOutcome {
  switch (overrideState) {
    case "conflict":
      return "D-CONFLICT";
    case "consistent":
      return "D-CONSISTENT";
    case "not_comparable":
      return "D-NOT-COMPARABLE";
    default:
      return "D-AMBIGUOUS";
  }
}

/**
 * Map a derived D-outcome to the candidate's final state.
 *
 * Only D-CONFLICT is a contradiction. Every D-DIFFERENT-* outcome is a
 * legitimate difference — a different basis, period, scenario, attribution,
 * scope, or measurement basis — which is not a conflict and must not be
 * reported as one. That is the false positive the 16-outcome derivation exists
 * to prevent, so the default is `not_comparable`, never `conflict`.
 */
export function stateForDOutcome(
  dOutcome: DOutcome,
): "consistent" | "conflict" | "not_comparable" | "unresolved" {
  switch (dOutcome) {
    case "D-CONFLICT":
      return "conflict";
    case "D-CONSISTENT":
      return "consistent";
    case "D-NOT-COMPARABLE":
      return "not_comparable";
    case "D-INSUFFICIENT-EVIDENCE":
    case "D-AMBIGUOUS":
      return "unresolved";
    default:
      // D-DIFFERENT-*, D-QUALIFIED-POSITION, D-UPDATED-POSITION: a real
      // difference, not a contradiction.
      return "not_comparable";
  }
}
