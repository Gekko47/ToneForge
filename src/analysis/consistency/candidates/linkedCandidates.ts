/**
 * Candidates that exist only because the model linked two claims (Batch 53).
 * Retrieval follows the links through the claim index; nothing is scanned
 * pairwise, and a document without links adds no candidates.
 */
import type { ConsistencyCandidate, ConsistencyCheckId, DecisionSubject } from "../contracts";
import type { ClaimLink } from "../contracts/claimLinks";
import type { NormalisedClaim } from "../normalisation";
import { evidenceIdsFor, makeCandidate, type RetrievalContext } from "./kit";

interface LinkedPair {
  readonly source: NormalisedClaim;
  readonly target: NormalisedClaim;
}

function linkedPairs(ctx: RetrievalContext, types: readonly ClaimLink["type"][]): LinkedPair[] {
  return ctx.indices.claims.claimIds.flatMap((claimId) => {
    const source = ctx.indices.claims.byId(claimId);
    return (source?.claim.links ?? []).flatMap((link) => {
      if (!types.includes(link.type)) return [];
      const target = ctx.indices.claims.byId(link.targetClaimId);
      return source === null || target === null ? [] : [{ source, target }];
    });
  });
}

function candidateFor(
  ctx: RetrievalContext,
  checkId: ConsistencyCheckId,
  ordinal: number,
  subject: DecisionSubject,
  claimIds: readonly string[],
  reasonCode: string,
): ConsistencyCandidate {
  return makeCandidate(
    checkId,
    ordinal,
    subject,
    claimIds,
    {
      reasonCodes: [reasonCode],
      sharedEntityIds: [],
      sharedEventIds: [],
      sharedProgrammeIds: [],
      sharedMetricIds: [],
    },
    evidenceIdsFor(claimIds, ctx),
  );
}

/** A conclusion paired with a finding it says it answers or is derived from. */
export function conclusionFindingCandidates(
  ctx: RetrievalContext,
  firstOrdinal: number,
): ConsistencyCandidate[] {
  return linkedPairs(ctx, ["answers", "derived_from"]).map(({ source, target }, index) =>
    candidateFor(
      ctx,
      "C9",
      firstOrdinal + index,
      {
        kind: "section",
        heading: `${source.claim.predicate.text} and ${target.claim.predicate.text}`,
      },
      [target.claim.id, source.claim.id],
      "conclusion-contradicts-finding",
    ),
  );
}

const sameFrame = (a: NormalisedClaim, b: NormalisedClaim): boolean =>
  a.claim.scope.kind === b.claim.scope.kind && a.claim.scenario?.type === b.claim.scenario?.type;

/** An assumption a conclusion rests on, against statements framed differently. */
export function dependentAssumptionCandidates(
  ctx: RetrievalContext,
  firstOrdinal: number,
): ConsistencyCandidate[] {
  const pairs = linkedPairs(ctx, ["assumes"]).flatMap(({ target }) => {
    const related = target.claim.subjectIds.flatMap((id) => ctx.indices.entities.claimsFor(id));
    return [...new Set(related)].flatMap((otherId) => {
      const other = ctx.indices.claims.byId(otherId);
      return other === null || otherId === target.claim.id || sameFrame(target, other)
        ? []
        : [[target, other] as const];
    });
  });
  return pairs
    .slice(0, ctx.maxPerSubject)
    .map(([assumption, other], index) =>
      candidateFor(
        ctx,
        "C10",
        firstOrdinal + index,
        { kind: "term", term: assumption.claim.predicate.text },
        [assumption.claim.id, other.claim.id],
        "dependent-assumption-conflict",
      ),
    );
}
