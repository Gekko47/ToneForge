/**
 * Bind a plan to the policy its review ran under (ADR-0179).
 *
 * The apply gate then reads the author's own protection choices, and refuses
 * when the policy changed after the review. With no policy it keeps protecting
 * everything by type.
 */
import type { DeterministicReviewReport } from "../analysis/deterministic/contracts";
import type { Finding } from "../core/domain/Finding";
import type { GovernanceProfile, GovernanceRule } from "../core/domain/GovernanceProfile";

interface GovernedRequest {
  readonly report: DeterministicReviewReport;
  readonly governance?: GovernanceProfile | undefined;
}

export function planGovernance({ report, governance }: GovernedRequest): {
  governancePolicyRevision?: number;
  governanceRules?: GovernanceRule[];
} {
  if (governance === undefined) return {};
  const revision = report.governancePolicyRevision;
  if (revision === undefined) throw new Error("The review does not say which policy it used.");
  return { governancePolicyRevision: revision, governanceRules: governance.rules };
}

/** The author pressed the button for exactly these, which is the approval a rule can require. */
export function approvedByAuthor(findings: readonly Finding[]): Finding[] {
  return findings.map((finding) => ({ ...finding, status: "accepted" as const }));
}

export function applyGovernance(governance: GovernanceProfile | undefined): {
  governanceProfile?: GovernanceProfile;
  currentGovernancePolicyRevision?: number;
} {
  if (governance === undefined) return {};
  return { governanceProfile: governance, currentGovernancePolicyRevision: governance.version };
}
