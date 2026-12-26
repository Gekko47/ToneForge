/**
 * Apply report findings the author chose one at a time, or a safe batch of one
 * type. The ordinary planner turns them into a schema-v2 `ChangePlan` and the
 * reviewed-apply path keeps every gate: protection, freshness, conflicts,
 * managed Track Changes and verification.
 */
import type { DeterministicReviewReport } from "../analysis/deterministic/contracts";
import { planChanges } from "../changes/planner";
import type { GovernanceProfile } from "../core/domain/GovernanceProfile";
import { applyGovernance, approvedByAuthor, planGovernance } from "./applyGovernance";
import { applyReviewedPlan } from "./orchestrator";

export const FINDING_GONE = "That finding is no longer in the review.";
export const NOTHING_TO_CHANGE = "There is no automatic change for this finding.";
export const APPLY_FAILED = "The change could not be applied. Edit it in Word or skip it.";

export interface FindingApplyRequest {
  readonly report: DeterministicReviewReport;
  readonly findingIds: readonly string[];
  /** The policy in force; without it every protected paragraph stays protected. */
  readonly governance?: GovernanceProfile | undefined;
}

export interface FindingApplyOutcome {
  readonly verified: boolean;
  readonly changedCount: number;
  readonly refusal: string | null;
}

const refuse = (refusal: string): FindingApplyOutcome => ({
  verified: false,
  changedCount: 0,
  refusal,
});

export async function applyReportFindings(
  request: FindingApplyRequest,
): Promise<FindingApplyOutcome> {
  const { report } = request;
  const wanted = new Set(request.findingIds);
  const findings = report.findings.filter((finding) => wanted.has(finding.id));
  if (findings.length !== wanted.size || findings.length === 0) return refuse(FINDING_GONE);
  const identity = report.documentIdentity;
  const plan = planChanges({
    findings: approvedByAuthor(findings),
    docHash: identity.contentHash,
    baseDocId: identity.documentId,
    currentDocHash: identity.contentHash,
    documentId: identity.documentId,
    documentVersion: identity.documentVersion,
    structuralHash: identity.structuralHash,
    profileId: report.profileId,
    profileRevision: report.profileRevision,
    ...planGovernance(request),
  });
  if (plan.changes.length === 0) return refuse(NOTHING_TO_CHANGE);
  const result = await applyReviewedPlan({
    plan,
    coverage: { complete: report.coverage.complete },
    skipRemainingFindingsRefresh: true,
    ...applyGovernance(request.governance),
  });
  const changedCount = result.results.filter((entry) => entry.applied).length;
  if (result.applied && result.verified) return { verified: true, changedCount, refusal: null };
  return refuse(result.verificationError ?? APPLY_FAILED);
}
