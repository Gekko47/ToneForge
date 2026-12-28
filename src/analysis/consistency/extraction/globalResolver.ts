/**
 * Pass B: global canonical resolution (original §7).
 *
 * Pass A extracts each section locally; Pass B
 * resolves identity across the whole document.
 * Claims are ordered by their evidence position in
 * the document, party and reference ids are resolved
 * to deterministic canonical ids, and duplicates —
 * the same semantic claim extracted twice — collapse
 * into one. The survivors are handed to the evidence
 * validator, which assigns canonical ids after
 * validation.
 *
 * ToneForge owns the ids: the model never assigns
 * one, and a claim whose evidence does not resolve
 * keeps only its provisional id in the quarantine
 * record, for traceability.
 */

import type { ExpertReportClaim } from "../contracts";
import { remapLinks } from "../contracts/claimLinks";
import { canonicaliseClaimIds } from "./canonicalIdentity";
import { validateEvidence, type EvidenceValidationResult } from "./evidenceValidator";

/** What Pass B needs: the document and Pass A's claims. */
export interface CanonicalResolutionInput {
  documentId: string;
  text: string;
  claims: ExpertReportClaim[];
}

/** Stable JSON with sorted object keys, for semantic duplicate detection. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** The identity of a claim's semantic payload, excluding provisional id and provenance. */
function semanticIdentity(claim: ExpertReportClaim): string {
  const semantic: Partial<ExpertReportClaim> = { ...claim };
  delete semantic.id;
  delete semantic.reviewSessionId;
  delete semantic.extraction;
  delete semantic.links;
  return stableJson(semantic);
}

/**
 * Resolve Pass A's claims to canonical claims.
 *
 * Document order is evidence order: the anchor's
 * start offset is the claim's position in the
 * document, so sorting by it orders claims the way
 * a reader meets them, whatever order the batches
 * produced. Party and reference ids are canonicalised
 * before duplicates are collapsed: two claims are the
 * same only when their full semantic payloads match,
 * so differing polarity, adoption, scenario, temporal
 * context, values, or scope stay distinct claims.
 */
export function resolveCanonicalClaims(input: CanonicalResolutionInput): EvidenceValidationResult {
  const ordered = [...input.claims].sort((a, b) => a.evidence.startOffset - b.evidence.startOffset);
  const canonical = canonicaliseClaimIds(ordered, input.text);
  const seen = new Map<string, string>();
  const keptId = new Map<string, string>();
  const distinct: ExpertReportClaim[] = [];
  canonical.forEach((claim) => {
    const identity = semanticIdentity(claim);
    const earlier = seen.get(identity);
    keptId.set(claim.id, earlier ?? claim.id);
    if (earlier !== undefined) {
      return;
    }
    seen.set(identity, claim.id);
    distinct.push(claim);
  });

  return validateEvidence({
    documentId: input.documentId,
    text: input.text,
    claims: distinct.map((claim) => remapLinks(claim, (id) => keptId.get(id))),
  });
}
