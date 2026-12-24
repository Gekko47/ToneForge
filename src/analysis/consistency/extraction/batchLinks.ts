/** Turn one batch's labelled links into links between that batch's claims. */
import { ClaimLinkTypeSchema, MAX_CLAIM_LINKS, type ClaimLink } from "../contracts/claimLinks";
import type { ExpertReportClaim } from "../contracts";

export interface LabelledClaim {
  readonly claim: ExpertReportClaim;
  /** The label the model gave this claim within its batch. */
  readonly ref?: string | undefined;
  readonly links?: readonly { type: string; target: string }[] | undefined;
}

export function attachBatchLinks(batch: readonly LabelledClaim[]): {
  claims: ExpertReportClaim[];
  droppedLinks: number;
} {
  const byRef = new Map(
    batch.flatMap((entry) => (entry.ref === undefined ? [] : [[entry.ref, entry.claim.id]])),
  );
  let droppedLinks = 0;
  const claims = batch.map((entry) => {
    const stated = entry.links ?? [];
    const links: ClaimLink[] = stated.flatMap((link) => {
      const type = ClaimLinkTypeSchema.safeParse(link.type);
      const target = byRef.get(link.target);
      return type.success && target !== undefined && target !== entry.claim.id
        ? [{ type: type.data, targetClaimId: target }]
        : [];
    });
    const kept = links.slice(0, MAX_CLAIM_LINKS);
    droppedLinks += stated.length - kept.length;
    return kept.length === 0 ? entry.claim : { ...entry.claim, links: kept };
  });
  return { claims, droppedLinks };
}
