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

const linksTo = (from: NormalisedClaim, to: NormalisedClaim, type?: string): boolean =>
  from.claim.links?.some(
    (link) => link.targetClaimId === to.claim.id && (type === undefined || link.type === type),
  ) === true;

/**
 * Whether two figures or states may be set against each other. The other checks pair claims
 * by subject. C9 takes a whole section, where two figures are of one thing only when the
 * claims name a subject in common or one is linked to the other.
 */
export function mayContradict(
  left: NormalisedClaim,
  right: NormalisedClaim,
  checkId: ConsistencyCheckId,
): boolean {
  return (
    checkId !== "C9" ||
    linksTo(left, right) ||
    linksTo(right, left) ||
    left.claim.subjectIds.some((id) => right.claim.subjectIds.includes(id))
  );
}

export function relationGate(
  left: NormalisedClaim,
  right: NormalisedClaim,
  checkId: ConsistencyCheckId,
): RelationGateResult | null {
  // A position the document says it has replaced is not a second position.
  if (linksTo(left, right, "supersedes") || linksTo(right, left, "supersedes")) {
    return blocked("superseded-position");
  }
  if (checkId !== "C9" || linksTo(left, right) || linksTo(right, left)) return null;
  // A section holds many subjects; two unrelated ones cannot contradict.
  const [a, b] = [left.claim.subjectIds, right.claim.subjectIds];
  const disjoint = a.length > 0 && b.length > 0 && !a.some((id) => b.includes(id));
  return disjoint ? blocked("different-subject") : null;
}
