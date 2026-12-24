/**
 * Optional links between claims (Batch 53 / D16). Links are only ever what the
 * extraction model states; none is inferred locally.
 */
import { z } from "zod";

export const ClaimLinkTypeSchema = z.enum([
  "supported_by",
  "derived_from",
  "assumes",
  "qualifies",
  "contradicts",
  "supersedes",
  "answers",
  "summarises",
]);
export type ClaimLinkType = z.infer<typeof ClaimLinkTypeSchema>;

export const MAX_CLAIM_LINKS = 8;

export const ClaimLinkSchema = z.object({
  type: ClaimLinkTypeSchema,
  targetClaimId: z.string().trim().min(1),
});
export type ClaimLink = z.infer<typeof ClaimLinkSchema>;

/**
 * Point each claim's links at the targets' new ids. A link whose target has no
 * new id is dropped; a claim left with none has no `links` at all.
 */
export function remapLinks<T extends { id: string; links?: ClaimLink[] | undefined }>(
  claim: T,
  idFor: (oldId: string) => string | undefined,
): T {
  if (claim.links === undefined) return claim;
  const links = claim.links.flatMap((link) => {
    const targetClaimId = idFor(link.targetClaimId);
    return targetClaimId === undefined ? [] : [{ type: link.type, targetClaimId }];
  });
  const { links: _old, ...rest } = claim;
  return (links.length === 0 ? rest : { ...rest, links }) as T;
}
