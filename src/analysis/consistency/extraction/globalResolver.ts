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

import type { ExpertReportClaim, PartyRef } from "../contracts";
import { normalizeForComparison } from "../checks/primitives";
import { remapLinks } from "../contracts/claimLinks";
import { validateEvidence, type EvidenceValidationResult } from "./evidenceValidator";

/** What Pass B needs: the document and Pass A's claims. */
export interface CanonicalResolutionInput {
  documentId: string;
  text: string;
  claims: ExpertReportClaim[];
}

/** A deterministic id derived from a normalised label or reference. */
function canonicalReferenceId(value: string): string {
  const normalised = normalizeForComparison(value).replace(/\s+/g, "-");
  return normalised.length > 0 ? normalised : value.trim();
}

/**
 * Allocate a canonical id that cannot collide with a different source text.
 *
 * Labels `A B` and `A-B` both canonicalise to `a-b`; the second gets a
 * deterministic suffix so distinct identities never merge.
 */
function allocateCanonicalId(base: string, sourceKey: string, owners: Map<string, string>): string {
  const owner = owners.get(base);
  if (owner === undefined || owner === sourceKey) {
    owners.set(base, sourceKey);
    return base;
  }
  const suffix = encodeURIComponent(sourceKey);
  let candidate = `${base}--${suffix}`;
  let attempt = 1;
  while (owners.has(candidate) && owners.get(candidate) !== sourceKey) {
    attempt += 1;
    candidate = `${base}--${suffix}-${attempt}`;
  }
  owners.set(candidate, sourceKey);
  return candidate;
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

/** Every party reference a claim carries. */
function partyReferences(claim: ExpertReportClaim): PartyRef[] {
  const refs: PartyRef[] = [claim.speaker];
  if (claim.attributedTo !== undefined) refs.push(claim.attributedTo);
  if (claim.scenario?.owner !== undefined) refs.push(claim.scenario.owner);
  if (claim.responsibility?.party !== undefined) refs.push(claim.responsibility.party);
  return refs;
}

/**
 * Rewrite model-provided party and reference ids to deterministic
 * canonical ids.
 *
 * A model may emit the same party under different labels or different
 * ids in different batches. Each party id and normalised party name is
 * unioned into one cluster, and every reference id is mapped through
 * the cluster when it names a known party, or canonicalised from its
 * own text otherwise. The rewrite is deterministic for a given claim
 * order and makes the same entity reach the same index entry.
 */
function canonicaliseClaimIds(claims: readonly ExpertReportClaim[]): ExpertReportClaim[] {
  const parent = new Map<string, string>();
  const ensure = (key: string): void => {
    if (!parent.has(key)) parent.set(key, key);
  };
  const find = (key: string): string => {
    let root = key;
    while (parent.get(root) !== undefined && parent.get(root) !== root) {
      root = parent.get(root) as string;
    }
    let current = key;
    while (current !== root) {
      const next = parent.get(current);
      if (next === undefined) break;
      parent.set(current, root);
      current = next;
    }
    return root;
  };
  const union = (a: string, b: string): void => {
    ensure(a);
    ensure(b);
    const rootA = find(a);
    const rootB = find(b);
    if (rootA !== rootB) parent.set(rootB, rootA);
  };

  const refs: PartyRef[] = [];
  claims.forEach((claim) => {
    partyReferences(claim).forEach((ref) => {
      refs.push(ref);
      union(`id:${ref.id}`, `label:${normalizeForComparison(ref.name)}`);
    });
  });

  const labelForRoot = new Map<string, string>();
  refs.forEach((ref) => {
    const root = find(`id:${ref.id}`);
    if (!labelForRoot.has(root)) labelForRoot.set(root, ref.name);
  });
  const canonicalOwners = new Map<string, string>();
  const canonicalPartyId = new Map<string, string>();
  labelForRoot.forEach((label, root) => {
    const sourceKey = normalizeForComparison(label);
    canonicalPartyId.set(
      root,
      allocateCanonicalId(`party-${canonicalReferenceId(label)}`, sourceKey, canonicalOwners),
    );
  });

  const rewrittenParties = new Map<string, string>();
  const rewritePartyId = (raw: string): string => {
    const cached = rewrittenParties.get(raw);
    if (cached !== undefined) return cached;
    const idKey = `id:${raw}`;
    const labelKey = `label:${normalizeForComparison(raw)}`;
    const root = parent.has(idKey)
      ? find(idKey)
      : parent.has(labelKey)
        ? find(labelKey)
        : undefined;
    const canonical =
      (root === undefined ? undefined : canonicalPartyId.get(root)) ??
      allocateCanonicalId(canonicalReferenceId(raw), normalizeForComparison(raw), canonicalOwners);
    rewrittenParties.set(raw, canonical);
    return canonical;
  };

  const rewrittenReferences = new Map<string, string>();
  const rewriteReferenceId = (raw: string): string => {
    const cached = rewrittenReferences.get(raw);
    if (cached !== undefined) return cached;
    const idKey = `id:${raw}`;
    const root = parent.has(idKey) ? find(idKey) : undefined;
    const canonical =
      (root === undefined ? undefined : canonicalPartyId.get(root)) ??
      allocateCanonicalId(canonicalReferenceId(raw), normalizeForComparison(raw), canonicalOwners);
    rewrittenReferences.set(raw, canonical);
    return canonical;
  };
  const rewriteIds = (ids: readonly string[]): string[] => [
    ...new Set(ids.map(rewriteReferenceId)),
  ];
  const rewriteParty = (party: PartyRef): PartyRef => ({
    ...party,
    id: rewritePartyId(party.id),
  });

  return claims.map((claim) => ({
    ...claim,
    speaker: rewriteParty(claim.speaker),
    ...(claim.attributedTo === undefined ? {} : { attributedTo: rewriteParty(claim.attributedTo) }),
    ...(claim.scenario === undefined || claim.scenario.owner === undefined
      ? {}
      : { scenario: { ...claim.scenario, owner: rewriteParty(claim.scenario.owner) } }),
    ...(claim.responsibility === undefined || claim.responsibility.party === undefined
      ? {}
      : {
          responsibility: {
            ...claim.responsibility,
            party: rewriteParty(claim.responsibility.party),
          },
        }),
    subjectIds: rewriteIds(claim.subjectIds),
    objectIds: rewriteIds(claim.objectIds),
    workItemIds: rewriteIds(claim.workItemIds),
    eventIds: rewriteIds(claim.eventIds),
    programmeIds: rewriteIds(claim.programmeIds),
    documentRefIds: rewriteIds(claim.documentRefIds),
  }));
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
  const canonical = canonicaliseClaimIds(ordered);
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
