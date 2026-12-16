/**
 * Context expansion (R5, original §23).
 *
 * Typed CTX-* expansion, index-first, one pass.
 * Rules:
 * 1. Retrieve only requested context
 * 2. Index-first
 * 3. Never append whole report
 * 4. One expansion pass by default
 * 5. Rerun only unanswered questions
 * 6. Still unresolved → insufficient evidence
 * No agentic loop.
 */

import type { ConsistencyIndices } from "../indices/buildIndices";
import { predicateTerms } from "../indices/TerminologyIndex";
import { claimCitations } from "../indices/ReferenceIndex";
import { sectionKey } from "../indices/SectionIndex";
import type { NormalisedClaim } from "../normalisation";
import type { ConsistencyCandidate } from "../contracts";
import type { ContextRequestKind } from "../contracts/plan";

/**
 * Context request types (original §23).
 *
 * Aliased to the plan contract's enum so the vocabulary has one source. The
 * plan owns what a question may ask for; this module owns how it is retrieved.
 */
export type ContextRequestType = ContextRequestKind;

/** A context request from the decision model. */
export interface ContextRequest {
  readonly type: ContextRequestType;
  readonly candidateId: string;
  readonly parameters: Record<string, unknown>;
}

/** The result of a context expansion. */
export interface ContextExpansionResult {
  readonly request: ContextRequest;
  readonly content: string;
  readonly source: "index" | "document";
}

/** Expand context for a set of requests, capped by the expansion budget. */
export function expandContext(
  requests: readonly ContextRequest[],
  indices: ConsistencyIndices,
  claims: readonly NormalisedClaim[],
  candidates: readonly ConsistencyCandidate[],
  documentText: string,
  maxExpansions: number = Number.POSITIVE_INFINITY,
): ContextExpansionResult[] {
  const results: ContextExpansionResult[] = [];
  if (maxExpansions <= 0) return results;

  requests.slice(0, maxExpansions).forEach((request) => {
    const expanded = expandSingleContext(request, indices, claims, candidates, documentText);
    results.push({
      request,
      content: expanded.content,
      source: expanded.source,
    });
  });

  return results;
}

/**
 * The normalised claims a candidate retrieved.
 *
 * A `ContextRequest` names a candidate, not a claim: the model asks
 * about the subject it is deciding, and the candidate holds the claims
 * that subject grouped. Resolving through the candidate keeps the
 * request honest — a claim id that is not in the candidate is not
 * context for it.
 */
function claimsForCandidate(
  candidateId: string,
  candidates: readonly ConsistencyCandidate[],
  claims: readonly NormalisedClaim[],
): NormalisedClaim[] {
  const candidate = candidates.find((c) => c.id === candidateId);
  if (candidate === undefined) return [];
  const ids = new Set(candidate.claimIds);
  return claims.filter((c) => ids.has(c.claim.id));
}

/**
 * The parameters a request kind needs, resolved from the candidate's claims.
 *
 * The plan contract carries only the *vocabulary* of a context request (the
 * kind); the retrieval instruction — kind + candidate + parameters — is owned
 * here. A kind that reads the candidate's own claims needs no parameter and
 * resolves to `{}`. A kind that reads an index keyed by something else
 * (an event, a programme, a term, a citation, a section) resolves that key
 * from the candidate's claims, so the expander is never handed a parameterless
 * request that can only answer "No … provided".
 *
 * Returns `null` when a required key cannot be resolved from the candidate —
 * the caller drops the request rather than issuing one that cannot be answered.
 */
export function resolveContextParameters(
  type: ContextRequestType,
  candidateId: string,
  candidates: readonly ConsistencyCandidate[],
  claims: readonly NormalisedClaim[],
): Record<string, unknown> | null {
  const candidateClaims = claimsForCandidate(candidateId, candidates, claims);
  if (candidateClaims.length === 0) return null;

  switch (type) {
    case "CTX-EVENT-HISTORY": {
      const eventId = candidateClaims.flatMap((c) => c.claim.eventIds)[0];
      return eventId === undefined ? null : { eventId };
    }
    case "CTX-PROGRAMME-HISTORY": {
      const programmeId = candidateClaims.flatMap((c) => c.claim.programmeIds)[0];
      return programmeId === undefined ? null : { programmeId };
    }
    case "CTX-TERM-DEFINITION": {
      const term = candidateClaims.flatMap((c) => predicateTerms(c.claim.predicate.text))[0];
      return term === undefined ? null : { term };
    }
    case "CTX-REFERENCE-CONTENT": {
      const reference = candidateClaims.flatMap((c) => claimCitations(c.claim))[0];
      return reference === undefined ? null : { reference };
    }
    case "CTX-SECTION-SUMMARY": {
      const section = candidateClaims.map((c) => sectionKey(c.claim.evidence))[0];
      return section === undefined ? null : { section };
    }
    // Candidate-derived kinds read the candidate's own claims, so they need no
    // parameter and are always resolvable.
    case "CTX-SURROUNDING-PARAGRAPHS":
    case "CTX-RELATED-CLAIMS":
    case "CTX-VALUATION-BASIS":
    case "CTX-MEASUREMENT-BASIS":
      return {};
    default:
      return null;
  }
}

type ExpandedSingle = { content: string; source: "index" | "document" };

/** Expand a single context request, tracking whether document text was used. */
function expandSingleContext(
  request: ContextRequest,
  indices: ConsistencyIndices,
  claims: readonly NormalisedClaim[],
  candidates: readonly ConsistencyCandidate[],
  documentText: string,
): ExpandedSingle {
  switch (request.type) {
    case "CTX-SURROUNDING-PARAGRAPHS":
      return {
        content: expandSurroundingParagraphs(request, indices, claims, candidates, documentText),
        source: "document",
      };
    case "CTX-EVENT-HISTORY":
      return { content: expandEventHistory(request, indices, claims), source: "index" };
    case "CTX-PROGRAMME-HISTORY":
      return { content: expandProgrammeHistory(request, indices, claims), source: "index" };
    case "CTX-TERM-DEFINITION":
      return { content: expandTermDefinition(request, indices, claims), source: "index" };
    case "CTX-RELATED-CLAIMS":
      return {
        content: expandRelatedClaims(request, indices, claims, candidates),
        source: "index",
      };
    case "CTX-VALUATION-BASIS":
      return {
        content: expandValuationBasis(request, indices, claims, candidates),
        source: "index",
      };
    case "CTX-MEASUREMENT-BASIS":
      return {
        content: expandMeasurementBasis(request, indices, claims, candidates),
        source: "index",
      };
    case "CTX-REFERENCE-CONTENT":
      return { content: expandReferenceContent(request, indices, claims), source: "index" };
    case "CTX-SECTION-SUMMARY": {
      const section = expandSectionSummary(request, indices, claims, documentText);
      return { content: section.content, source: section.source };
    }
    default:
      return { content: `Unknown context type: ${request.type}`, source: "index" };
  }
}

/** Paragraph character spans separated by blank lines. */
function paragraphSpans(documentText: string): { start: number; end: number }[] {
  const breaks = [...documentText.matchAll(/\r?\n\s*\r?\n/g)].map((match) => {
    const start = match.index ?? 0;
    return { start, end: start + match[0].length };
  });
  const spans: { start: number; end: number }[] = [];
  let cursor = 0;
  breaks.forEach((entry) => {
    if (entry.start > cursor) spans.push({ start: cursor, end: entry.start });
    cursor = entry.end;
  });
  if (cursor < documentText.length) spans.push({ start: cursor, end: documentText.length });
  return spans;
}

/** Slice the paragraph containing the anchor plus its immediate neighbours. */
function sliceSurroundingParagraphs(
  documentText: string,
  startOffset: number,
  endOffset: number,
): string | null {
  if (documentText.length === 0) return null;
  const spans = paragraphSpans(documentText);
  if (spans.length === 0) return null;
  const index = spans.findIndex((span) => startOffset >= span.start && startOffset <= span.end);
  const resolvedIndex =
    index !== -1
      ? index
      : spans.findIndex((span) => endOffset >= span.start && endOffset <= span.end);
  if (resolvedIndex === -1) return null;
  const first = spans[Math.max(0, resolvedIndex - 1)]!;
  const last = spans[Math.min(spans.length - 1, resolvedIndex + 1)]!;
  const sliced = documentText.slice(first.start, last.end).trim();
  return sliced.length > 0 ? sliced : null;
}

/** CTX-SURROUNDING-PARAGRAPHS: surrounding paragraph text from evidence offsets. */
function expandSurroundingParagraphs(
  request: ContextRequest,
  _indices: ConsistencyIndices,
  claims: readonly NormalisedClaim[],
  candidates: readonly ConsistencyCandidate[],
  documentText: string,
): string {
  const candidateClaims = claimsForCandidate(request.candidateId, candidates, claims);
  if (candidateClaims.length === 0) return "Candidate not found";

  const anchor = candidateClaims[0]?.claim.evidence;
  if (anchor === undefined) return "No evidence anchor";

  const sliced = sliceSurroundingParagraphs(documentText, anchor.startOffset, anchor.endOffset);
  return sliced ?? anchor.exactText;
}

/** CTX-EVENT-HISTORY: all claims about an event. */
function expandEventHistory(
  request: ContextRequest,
  indices: ConsistencyIndices,
  claims: readonly NormalisedClaim[],
): string {
  const eventId = request.parameters.eventId as string | undefined;
  if (eventId === undefined) return "No event ID provided";

  const claimIds = indices.events.claimsFor(eventId);
  const eventClaims = claimIds
    .map((id: string) => claims.find((c) => c.claim.id === id))
    .filter((c): c is NormalisedClaim => c !== undefined);

  if (eventClaims.length === 0) return "No claims found for event";

  return eventClaims.map((c) => `${c.claim.id}: ${c.claim.predicate.text}`).join("\n");
}

/** CTX-PROGRAMME-HISTORY: all claims about a programme. */
function expandProgrammeHistory(
  request: ContextRequest,
  indices: ConsistencyIndices,
  claims: readonly NormalisedClaim[],
): string {
  const programmeId = request.parameters.programmeId as string | undefined;
  if (programmeId === undefined) return "No programme ID provided";

  const claimIds = indices.programmes.claimsFor(programmeId);
  const programmeClaims = claimIds
    .map((id: string) => claims.find((c) => c.claim.id === id))
    .filter((c): c is NormalisedClaim => c !== undefined);

  if (programmeClaims.length === 0) return "No claims found for programme";

  return programmeClaims.map((c) => `${c.claim.id}: ${c.claim.predicate.text}`).join("\n");
}

/** Whether a claim states or qualifies a term definition. */
function isDefinitionLike(claim: NormalisedClaim): boolean {
  const kind = claim.claim.predicate.kind?.toLowerCase();
  if (kind === "definition" || kind === "defines") return true;
  if (claim.claim.claimClass === "QUALIFICATION") return true;
  if (
    claim.claim.claimClass === "EXPERT_OPINION" ||
    claim.claim.claimClass === "EXPERT_CONCLUSION"
  ) {
    return true;
  }
  return /\bmeans\b/i.test(claim.claim.predicate.text);
}

/** CTX-TERM-DEFINITION: definition of a term. */
function expandTermDefinition(
  request: ContextRequest,
  indices: ConsistencyIndices,
  claims: readonly NormalisedClaim[],
): string {
  const term = request.parameters.term as string | undefined;
  if (term === undefined) return "No term provided";

  const claimIds = indices.terminology.claimsFor(term);
  const definitions = claimIds
    .map((id: string) => claims.find((c) => c.claim.id === id))
    .filter((c): c is NormalisedClaim => c !== undefined)
    .filter(isDefinitionLike);

  if (definitions.length === 0) return "No definition found for term";

  return definitions.map((c) => `${c.claim.id}: ${c.claim.predicate.text}`).join("\n");
}

/** CTX-RELATED-CLAIMS: claims sharing entity/event. */
function expandRelatedClaims(
  request: ContextRequest,
  indices: ConsistencyIndices,
  claims: readonly NormalisedClaim[],
  candidates: readonly ConsistencyCandidate[],
): string {
  const candidateClaims = claimsForCandidate(request.candidateId, candidates, claims);
  if (candidateClaims.length === 0) return "Candidate not found";

  const candidateClaimIds = new Set(candidateClaims.map((c) => c.claim.id));
  const entityIds = candidateClaims.flatMap((c) => c.claim.subjectIds);
  const eventIds = candidateClaims.flatMap((c) => c.claim.eventIds);

  const relatedIds = new Set<string>();
  for (const entityId of entityIds) {
    const ids = indices.entities.claimsFor(entityId);
    ids.forEach((id: string) => relatedIds.add(id));
  }
  for (const eventId of eventIds) {
    const ids = indices.events.claimsFor(eventId);
    ids.forEach((id: string) => relatedIds.add(id));
  }

  const relatedClaims = [...relatedIds]
    .map((id: string) => claims.find((c) => c.claim.id === id))
    .filter((c): c is NormalisedClaim => c !== undefined)
    .filter((c) => !candidateClaimIds.has(c.claim.id));

  if (relatedClaims.length === 0) return "No related claims found";

  return relatedClaims.map((c) => `${c.claim.id}: ${c.claim.predicate.text}`).join("\n");
}

/** CTX-VALUATION-BASIS: valuation period and method. */
function expandValuationBasis(
  request: ContextRequest,
  _indices: ConsistencyIndices,
  claims: readonly NormalisedClaim[],
  candidates: readonly ConsistencyCandidate[],
): string {
  const candidateClaims = claimsForCandidate(request.candidateId, candidates, claims);
  if (candidateClaims.length === 0) return "Candidate not found";

  const parts: string[] = [];
  for (const claim of candidateClaims) {
    const quantum = claim.claim.quantum;
    if (quantum === undefined) continue;
    if (quantum.valuationPeriod !== undefined) {
      const vp = quantum.valuationPeriod;
      parts.push(`Valuation period: ${vp.start?.raw ?? "unknown"} to ${vp.end?.raw ?? "unknown"}`);
    }
    if (quantum.valuationMethod !== undefined) {
      parts.push(`Valuation method: ${quantum.valuationMethod}`);
    }
    if (quantum.basis !== undefined) {
      parts.push(`Basis: ${quantum.basis}`);
    }
  }

  return parts.length > 0 ? parts.join("\n") : "No valuation basis information";
}

/** CTX-MEASUREMENT-BASIS: delay analysis method. */
function expandMeasurementBasis(
  request: ContextRequest,
  _indices: ConsistencyIndices,
  claims: readonly NormalisedClaim[],
  candidates: readonly ConsistencyCandidate[],
): string {
  const candidateClaims = claimsForCandidate(request.candidateId, candidates, claims);
  if (candidateClaims.length === 0) return "Candidate not found";

  const parts: string[] = [];
  for (const claim of candidateClaims) {
    const delay = claim.claim.delay;
    if (delay === undefined) continue;
    if (delay.analysisMethod !== undefined) {
      parts.push(`Analysis method: ${delay.analysisMethod}`);
    }
    if (delay.analysisWindow !== undefined) {
      const aw = delay.analysisWindow;
      parts.push(`Analysis window: ${aw.start?.raw ?? "unknown"} to ${aw.end?.raw ?? "unknown"}`);
    }
    if (delay.programmeBasis !== undefined) {
      parts.push(`Programme basis: ${delay.programmeBasis}`);
    }
  }

  return parts.length > 0 ? parts.join("\n") : "No measurement basis information";
}

/** CTX-REFERENCE-CONTENT: content of a cited reference. */
function expandReferenceContent(
  request: ContextRequest,
  indices: ConsistencyIndices,
  claims: readonly NormalisedClaim[],
): string {
  const reference = request.parameters.reference as string | undefined;
  if (reference === undefined) return "No reference provided";

  const claimIds = indices.references.claimsFor(reference);
  const refClaims = claimIds
    .map((id: string) => claims.find((c) => c.claim.id === id))
    .filter((c): c is NormalisedClaim => c !== undefined);

  if (refClaims.length === 0) return "No claims cite this reference";

  return refClaims.map((c) => `${c.claim.id}: ${c.claim.predicate.text}`).join("\n");
}

/** CTX-SECTION-SUMMARY: summary of a section. */
function expandSectionSummary(
  request: ContextRequest,
  indices: ConsistencyIndices,
  claims: readonly NormalisedClaim[],
  documentText: string,
): { content: string; source: "index" | "document" } {
  const section = request.parameters.section as string | undefined;
  if (section === undefined) return { content: "No section provided", source: "index" };

  const claimIds = indices.sections.claimsFor(section);
  const sectionClaims = claimIds
    .map((id: string) => claims.find((c) => c.claim.id === id))
    .filter((c): c is NormalisedClaim => c !== undefined);

  if (sectionClaims.length === 0) return { content: "No claims in section", source: "index" };

  // Also try to extract section text from document
  const sectionIndex = documentText.indexOf(`## ${section}`);
  if (sectionIndex !== -1) {
    const nextSectionIndex = documentText.indexOf("\n## ", sectionIndex + 1);
    const end = nextSectionIndex !== -1 ? nextSectionIndex : sectionIndex + 2000;
    const sectionText = documentText.slice(sectionIndex, end);
    return {
      content: `Section text:\n${sectionText}\n\nClaims in section:\n${sectionClaims.map((c) => `${c.claim.id}: ${c.claim.predicate.text}`).join("\n")}`,
      source: "document",
    };
  }

  return {
    content: sectionClaims.map((c) => `${c.claim.id}: ${c.claim.predicate.text}`).join("\n"),
    source: "index",
  };
}
