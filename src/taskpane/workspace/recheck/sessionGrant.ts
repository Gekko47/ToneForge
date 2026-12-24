/**
 * The session grant for re-checks (Batch 43).
 *
 * A Send grants re-checks of the same document with the same provider and
 * model, so the author is not asked again for their own edits. Anything else,
 * including withdrawing consent, needs a fresh Send.
 */
export interface SessionGrant {
  readonly documentId: string;
  readonly provider: string;
  readonly model: string;
}

export function grantCovers(grant: SessionGrant | null, request: SessionGrant): boolean {
  return (
    grant !== null &&
    grant.documentId === request.documentId &&
    grant.provider === request.provider &&
    grant.model === request.model
  );
}
