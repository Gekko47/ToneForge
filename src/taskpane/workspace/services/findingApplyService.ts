/**
 * Single-finding apply service (findings UX §6, D14): the only workspace
 * crossing into the reviewed-apply path for one report finding.
 */
import {
  applyReportFindings,
  type FindingApplyOutcome,
  type FindingApplyRequest,
} from "../../../reformat/findingApply";

export type { FindingApplyOutcome, FindingApplyRequest };

export function applyFindings(request: FindingApplyRequest): Promise<FindingApplyOutcome> {
  return applyReportFindings(request);
}
