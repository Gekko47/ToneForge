/** Gates on how two claims stand to each other (Batch 54). Each can only withhold. */
import type { NormalisedClaim } from "../normalisation";
import type { ConsistencyCheckId } from "../contracts";

export interface RelationGateResult {
  readonly state: "not_comparable";
  readonly reasonCodes: string[];
}

const blocked = (reason: string): RelationGateResult => ({
  state: "not_comparable",
  reasonCodes: [reason],
});

export function relationGate(
  left: NormalisedClaim,
  right: NormalisedClaim,
  checkId: ConsistencyCheckId,
): RelationGateResult | null {
  const linked = (from: NormalisedClaim, to: NormalisedClaim, type?: string): boolean =>
    from.claim.links?.some(
      (link) => link.targetClaimId === to.claim.id && (type === undefined || link.type === type),
    ) === true;
  // A position the document says it has replaced is not a second position.
  if (linked(left, right, "supersedes") || linked(right, left, "supersedes")) {
    return blocked("superseded-position");
  }
  if (checkId !== "C9" || linked(left, right) || linked(right, left)) return null;
  // A section holds many subjects; two unrelated ones cannot contradict.
  const [a, b] = [left.claim.subjectIds, right.claim.subjectIds];
  const disjoint = a.length > 0 && b.length > 0 && !a.some((id) => b.includes(id));
  return disjoint ? blocked("different-subject") : null;
}
