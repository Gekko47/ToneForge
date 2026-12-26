/**
 * One identity per party and thing, across separately read sections.
 *
 * Each section is read by its own model call, and the model makes up the ids in
 * its reply. An id therefore means something only inside the reply it came
 * from: "P1" in one section and "P1" in the next are two different parties
 * unless their names agree. Parties join across sections by name. Other
 * references join by their own words, so "handover" is one event everywhere,
 * while a bare code joins only when the document itself uses that code.
 */
import type { ExpertReportClaim, PartyRef } from "../contracts";
import { normalizeForComparison } from "../checks/primitives";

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

/** Every party reference a claim carries. */
function partyReferences(claim: ExpertReportClaim): PartyRef[] {
  const refs: PartyRef[] = [claim.speaker];
  if (claim.attributedTo !== undefined) refs.push(claim.attributedTo);
  if (claim.scenario?.owner !== undefined) refs.push(claim.scenario.owner);
  if (claim.responsibility?.party !== undefined) refs.push(claim.responsibility.party);
  return refs;
}

/** The section reply a claim came from: the only place its ids have meaning. */
const scopeOf = (claim: ExpertReportClaim): string => claim.extraction.batchId;

/** A party name as a reader compares it: no leading article, one form of "Limited". */
function partyNameKey(name: string): string {
  return normalizeForComparison(name)
    .replace(/[.,]/g, "")
    .replace(/^the /, "")
    .replace(/\blimited\b/g, "ltd");
}

const CODE = /^([a-z]{0,12})[\s_-]*(\d{1,4})$/i;

/** Whether an id is a bare code, such as "P1" or "event-2", that the document never uses. */
function isMadeUpCode(raw: string, text: string): boolean {
  const code = CODE.exec(raw.trim());
  if (code === null) return false;
  const [, letters = "", digits = ""] = code;
  if (letters === "") return true;
  return !new RegExp(`\\b${letters}[\\s_-]*${digits}\\b`, "i").test(text);
}

interface PartyClusters {
  /** The canonical id of the party this id names in this section, if any. */
  idIn(scope: string, id: string): string | undefined;
  /** The one party a descriptive id names wherever it is used, if there is exactly one. */
  idAnywhere(id: string): string | undefined;
}

/** Join party references by section-scoped id and by name. */
function clusterParties(
  claims: readonly ExpertReportClaim[],
  allocate: (base: string, sourceKey: string) => string,
): PartyClusters {
  const parent = new Map<string, string>();
  const find = (key: string): string => {
    let root = key;
    let next = parent.get(root);
    while (next !== undefined && next !== root) {
      root = next;
      next = parent.get(root);
    }
    return root;
  };
  const union = (a: string, b: string): void => {
    [a, b].forEach((key) => {
      if (!parent.has(key)) parent.set(key, key);
    });
    const [rootA, rootB] = [find(a), find(b)];
    if (rootA !== rootB) parent.set(rootB, rootA);
  };
  const idKey = (scope: string, id: string): string => `id:${JSON.stringify([scope, id])}`;

  const seen = claims.flatMap((claim) =>
    partyReferences(claim).map((ref) => ({ ref, key: idKey(scopeOf(claim), ref.id) })),
  );
  seen.forEach(({ ref, key }) => union(key, `name:${partyNameKey(ref.name)}`));

  const canonical = new Map<string, string>();
  const everywhere = new Map<string, Set<string>>();
  seen.forEach(({ ref, key }) => {
    const root = find(key);
    const id =
      canonical.get(root) ??
      allocate(`party-${canonicalReferenceId(ref.name)}`, normalizeForComparison(ref.name));
    canonical.set(root, id);
    everywhere.set(ref.id, (everywhere.get(ref.id) ?? new Set()).add(id));
  });

  return {
    idIn: (scope, id) => canonical.get(find(idKey(scope, id))),
    idAnywhere: (id) => {
      const ids = [...(everywhere.get(id) ?? [])];
      return ids.length === 1 ? ids[0] : undefined;
    },
  };
}

/**
 * Rewrite model-provided party and reference ids to deterministic canonical
 * ids. The rewrite depends only on claim order and the document text, and makes
 * the same party or thing reach the same index entry.
 */
export function canonicaliseClaimIds(
  claims: readonly ExpertReportClaim[],
  text: string,
): ExpertReportClaim[] {
  const owners = new Map<string, string>();
  const allocate = (base: string, sourceKey: string): string =>
    allocateCanonicalId(base, sourceKey, owners);
  const parties = clusterParties(claims, allocate);

  const madeUp = new Map<string, boolean>();
  const staysInSection = (raw: string): boolean => {
    const known = madeUp.get(raw) ?? isMadeUpCode(raw, text);
    madeUp.set(raw, known);
    return known;
  };
  const rewriteReferenceId = (scope: string, raw: string): string => {
    const named = parties.idIn(scope, raw);
    if (named !== undefined) return named;
    const local = staysInSection(raw);
    const elsewhere = local ? undefined : parties.idAnywhere(raw);
    if (elsewhere !== undefined) return elsewhere;
    const words = normalizeForComparison(raw);
    return allocate(canonicalReferenceId(raw), local ? `${words}@${scope}` : words);
  };

  return claims.map((claim) => {
    const scope = scopeOf(claim);
    const ids = (raw: readonly string[]): string[] => [
      ...new Set(raw.map((id) => rewriteReferenceId(scope, id))),
    ];
    const party = (ref: PartyRef): PartyRef => ({
      ...ref,
      id: parties.idIn(scope, ref.id) ?? ref.id,
    });
    return {
      ...claim,
      speaker: party(claim.speaker),
      ...(claim.attributedTo === undefined ? {} : { attributedTo: party(claim.attributedTo) }),
      ...(claim.scenario?.owner === undefined
        ? {}
        : { scenario: { ...claim.scenario, owner: party(claim.scenario.owner) } }),
      ...(claim.responsibility?.party === undefined
        ? {}
        : {
            responsibility: { ...claim.responsibility, party: party(claim.responsibility.party) },
          }),
      subjectIds: ids(claim.subjectIds),
      objectIds: ids(claim.objectIds),
      workItemIds: ids(claim.workItemIds),
      eventIds: ids(claim.eventIds),
      programmeIds: ids(claim.programmeIds),
      documentRefIds: ids(claim.documentRefIds),
    };
  });
}
