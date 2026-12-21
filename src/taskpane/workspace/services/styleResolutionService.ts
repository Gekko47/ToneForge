/**
 * Style group resolution action service (Batch 23, D14).
 *
 * The workspace page/controller never imports the planner or the orchestrator;
 * this narrow service is the only workspace module allowed to call the
 * reviewed-apply crossing for a group decision.
 */
import {
  applyStyleResolution,
  planStyleResolution,
  type StyleResolutionApplyOutcome,
  type StyleResolutionPlan,
  type StyleResolutionRequest,
} from "../../../reformat/styleResolutionApply";

export type { StyleResolutionApplyOutcome, StyleResolutionPlan, StyleResolutionRequest };

/** Plan one style resolution without applying it. */
export function planStyleGroupResolution(request: StyleResolutionRequest): StyleResolutionPlan {
  return planStyleResolution(request);
}

/** Apply one chosen style resolution through the reviewed-apply path. */
export async function applyStyleGroupResolution(
  request: StyleResolutionRequest,
): Promise<StyleResolutionApplyOutcome> {
  return applyStyleResolution(request);
}
