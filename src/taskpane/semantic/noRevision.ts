/** What to call a finished review that has no revision to offer. */
import type { SemanticReviewResult } from "../../analysis/semantic/contracts";

export function noRevisionTitle(
  result: Pick<SemanticReviewResult, "assessment" | "spanMatch">,
): string {
  if (result.spanMatch === false) return "The suggestion could not be used";
  return result.assessment.observations.some((item) => item.alignment !== "aligned")
    ? "No rewording suggested"
    : "Nothing to change";
}
