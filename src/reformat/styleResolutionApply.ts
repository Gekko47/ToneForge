/**
 * Style group resolutions crossing into the reviewed-apply path (Batch 23).
 *
 * A decision card choice becomes exact findings through `buildResolution`, and
 * the ordinary planner turns them into a schema-v2 `ChangePlan`. Apply calls
 * `applyReviewedPlan`, so protection, freshness, conflicts, managed Track
 * Changes and verification are the same gates as every other reviewed change.
 * The crossing returns a refusal instead of throwing or writing on its own.
 */
import type { DeterministicReviewReport } from "../analysis/deterministic/contracts";
import { planChanges } from "../changes/planner";
import type { Finding } from "../core/domain/Finding";
import type { GovernanceProfile } from "../core/domain/GovernanceProfile";
import type { ChangePlan } from "../core/domain/ChangePlan";
import type { ProfilePatch } from "../rules/variants/types";
import { buildResolution, type VariantManualEdit } from "../rules/variants/resolutions";
import { applyGovernance, approvedByAuthor, planGovernance } from "./applyGovernance";
import { applyReviewedPlan, type ApplyReviewedPlanResult } from "./orchestrator";

export interface StyleResolutionRequest {
  readonly report: DeterministicReviewReport;
  readonly groupKey: string;
  readonly optionId: string;
  /** The policy in force; without it every protected paragraph stays protected. */
  readonly governance?: GovernanceProfile | undefined;
}

export interface StyleResolutionPlan {
  readonly plan: ChangePlan | null;
  readonly findings: Finding[];
  readonly manual: VariantManualEdit[];
  readonly profilePatch?: ProfilePatch;
  readonly refusal: string | null;
}

export interface StyleResolutionApplyOutcome {
  readonly applied: boolean;
  readonly verified: boolean;
  readonly changedCount: number;
  readonly refusal: string | null;
  readonly findings: Finding[];
  readonly manual: VariantManualEdit[];
  readonly profilePatch?: ProfilePatch;
  readonly results: ApplyReviewedPlanResult["results"];
}

function refusalPlan(
  message: string,
  findings: Finding[],
  manual: VariantManualEdit[],
): StyleResolutionPlan {
  return { plan: null, findings, manual, refusal: message };
}

/** Build the reviewed plan for one chosen style resolution, without writing. */
export function planStyleResolution(request: StyleResolutionRequest): StyleResolutionPlan {
  const { report, groupKey, optionId } = request;
  const summary = report.variantGroups.find((group) => group.groupKey === groupKey);
  if (summary === undefined) {
    return refusalPlan("That style group is no longer in the review.", [], []);
  }
  const resolution = buildResolution(summary, optionId, report.variantOccurrences ?? []);
  if (resolution.profilePatch !== undefined && resolution.findings.length === 0) {
    return {
      plan: null,
      findings: resolution.findings,
      manual: resolution.manual,
      profilePatch: resolution.profilePatch,
      refusal: null,
    };
  }
  if (resolution.findings.length === 0) {
    const message =
      resolution.manual.length > 0
        ? "These occurrences need manual editing in Word."
        : "This choice changes nothing in the document.";
    return refusalPlan(message, resolution.findings, resolution.manual);
  }
  const identity = report.documentIdentity;
  const plan = planChanges({
    findings: approvedByAuthor(resolution.findings),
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
  return {
    plan,
    findings: resolution.findings,
    manual: resolution.manual,
    ...(resolution.profilePatch === undefined ? {} : { profilePatch: resolution.profilePatch }),
    refusal: null,
  };
}

/** Plan and apply one chosen style resolution through the reviewed-apply path. */
export async function applyStyleResolution(
  request: StyleResolutionRequest,
): Promise<StyleResolutionApplyOutcome> {
  const planned = planStyleResolution(request);
  if (planned.plan === null || planned.refusal !== null) {
    return {
      applied: false,
      verified: false,
      changedCount: 0,
      refusal: planned.refusal,
      findings: planned.findings,
      manual: planned.manual,
      ...(planned.profilePatch === undefined ? {} : { profilePatch: planned.profilePatch }),
      results: [],
    };
  }
  const result = await applyReviewedPlan({
    plan: planned.plan,
    coverage: { complete: request.report.coverage.complete },
    skipRemainingFindingsRefresh: true,
    ...applyGovernance(request.governance),
  });
  const changedCount = result.results.filter((entry) => entry.applied).length;
  const verified = result.applied && result.verified;
  return {
    applied: result.applied,
    verified,
    changedCount,
    refusal: verified
      ? null
      : (result.verificationError ?? "Apply failed. Try again or skip this group."),
    findings: planned.findings,
    manual: planned.manual,
    ...(planned.profilePatch === undefined ? {} : { profilePatch: planned.profilePatch }),
    results: result.results,
  };
}
