import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { resolveCanonicalClaims } from "../../../../../src/analysis/consistency/extraction/globalResolver";
import { validateEvidence } from "../../../../../src/analysis/consistency/extraction/evidenceValidator";
import {
  ExpertReportClaimSchema,
  type ExpertReportClaim,
} from "../../../../../src/analysis/consistency/contracts";
import {
  buildAliasIndex,
  collectAliasEntries,
  normaliseClaims,
} from "../../../../../src/analysis/consistency/normalisation";
import { buildIndices } from "../../../../../src/analysis/consistency/indices";
import { retrieveCandidates } from "../../../../../src/analysis/consistency/candidates";
import { attributionKey } from "../../../../../src/analysis/consistency/checks/primitives";
import { hashText } from "../../../../../src/shared/utils/text";

/** The input shape of a claim: defaulted facets may be omitted. */
type ClaimInput = z.input<typeof ExpertReportClaimSchema>;

/**
 * R2 Pass B tests: claims are ordered by their
 * position in the document, duplicates collapse,
 * and the survivors receive canonical ids from
 * the evidence validator — stable for the same
 * input, because ToneForge owns the ids.
 */

const TEXT = "The contractor reported a six-week delay. The quantum is 1,250,000 USD.";

function claimOn(cited: string, overrides: Partial<ClaimInput> = {}): ExpertReportClaim {
  const start = TEXT.indexOf(cited);
  if (start < 0) {
    throw new Error(`fixture text does not contain: ${cited}`);
  }
  const exactText = TEXT.slice(start, start + cited.length);
  return ExpertReportClaimSchema.parse({
    id: "provisional",
    reviewSessionId: "session-1",
    claimClass: "FACT_ASSERTION",
    predicate: { text: "a claim" },
    speaker: { id: "party-contractor", name: "The Contractor" },
    adoptionStatus: "author_opinion",
    polarity: "positive",
    evidence: {
      documentId: "doc-1",
      sectionPath: [],
      paragraphId: "p-1-0",
      startOffset: start,
      endOffset: start + cited.length,
      exactText,
      evidenceHash: hashText(exactText),
    },
    extraction: {
      modelId: "mock",
      pass: "local",
      batchId: "batch-1",
      extractedAt: "2026-10-06T00:00:00.000Z",
    },
    ...overrides,
  });
}

function resolve(claims: ExpertReportClaim[]) {
  return resolveCanonicalClaims({
    documentId: "doc-1",
    text: TEXT,
    claims,
  });
}

describe("Pass B global canonical resolution", () => {
  it("assigns canonical ids in document order", () => {
    const first = claimOn("a six-week delay", {
      predicate: { text: "the delay" },
    });
    const second = claimOn("1,250,000 USD", {
      predicate: { text: "the quantum" },
    });
    const result = resolve([second, first]);
    expect(result.claims.map((claim) => claim.id)).toEqual(["claim-1", "claim-2"]);
    expect(result.claims[0]?.predicate.text).toBe("the delay");
    expect(result.claims[1]?.predicate.text).toBe("the quantum");
  });

  it("collapses a duplicate claim extracted twice", () => {
    const claim = claimOn("a six-week delay");
    const result = resolve([claim, { ...claim }]);
    expect(result.claims).toHaveLength(1);
    expect(result.claims[0]?.id).toBe("claim-1");
  });

  it("keeps claims that differ only in polarity", () => {
    const positive = claimOn("a six-week delay", { polarity: "positive" });
    const negative = claimOn("a six-week delay", { polarity: "negative" });
    const result = resolve([positive, negative]);
    expect(result.claims).toHaveLength(2);
  });

  it("keeps claims that differ only in scenario", () => {
    const primary = claimOn("a six-week delay", { scenario: { type: "primary" } });
    const alternative = claimOn("a six-week delay", { scenario: { type: "alternative" } });
    const result = resolve([primary, alternative]);
    expect(result.claims).toHaveLength(2);
  });

  it("keeps claims that differ only in another semantic facet", () => {
    const author = claimOn("a six-week delay", { adoptionStatus: "author_opinion" });
    const reported = claimOn("a six-week delay", { adoptionStatus: "reported_party_position" });
    const result = resolve([author, reported]);
    expect(result.claims).toHaveLength(2);
  });

  it("keeps distinct claims that share a predicate but cite different spans", () => {
    const delay = claimOn("a six-week delay", {
      predicate: { text: "the delay" },
    });
    const quantum = claimOn("1,250,000 USD", {
      predicate: { text: "the delay" },
    });
    const result = resolve([delay, quantum]);
    expect(result.claims).toHaveLength(2);
  });

  it("keeps claims by different speakers that cite the same span", () => {
    const contractor = claimOn("a six-week delay");
    const employer = claimOn("a six-week delay", {
      speaker: { id: "party-employer", name: "The Employer" },
    });
    const result = resolve([contractor, employer]);
    expect(result.claims).toHaveLength(2);
  });

  it("produces canonical ids that are stable for the same input", () => {
    const claims = [claimOn("a six-week delay"), claimOn("1,250,000 USD")];
    const first = resolve(claims);
    const second = resolve(claims);
    expect(second.claims.map((claim) => claim.id)).toEqual(first.claims.map((claim) => claim.id));
    expect(second.registry).toEqual(first.registry);
  });

  it("quarantines a claim whose evidence does not resolve, keeping its provisional id", () => {
    const bad = claimOn("a six-week delay", {
      evidence: {
        documentId: "doc-1",
        sectionPath: [],
        paragraphId: "p-1-0",
        startOffset: 0,
        endOffset: 5,
        exactText: "nope",
        evidenceHash: hashText("nope"),
      },
    });
    const good = claimOn("1,250,000 USD");
    const result = resolve([bad, good]);
    expect(result.claims.map((claim) => claim.id)).toEqual(["claim-1"]);
    expect(result.registry.quarantined).toHaveLength(1);
    expect(result.registry.quarantined[0]?.claimId).toBe("provisional");
  });

  it("canonicalises party and reference ids deterministically", () => {
    const claim = claimOn("a six-week delay", {
      speaker: { id: "party-contractor", name: "The Contractor" },
      attributedTo: { id: "emp-raw", name: "The Employer" },
      subjectIds: ["Entity-Works", "party-contractor"],
      objectIds: ["Object A"],
      workItemIds: ["Work-Item"],
      eventIds: ["Event-Handover"],
      programmeIds: ["Programme-Base"],
      documentRefIds: ["doc-contract"],
      responsibility: {
        party: { id: "employer-raw", name: "the employer" },
        allocation: "fully",
      },
    });
    const result = resolve([claim]);
    const resolved = result.claims[0];
    expect(resolved?.speaker.id).toBe("party-the-contractor");
    expect(resolved?.attributedTo?.id).toBe("party-the-employer");
    expect(resolved?.responsibility?.party?.id).toBe("party-the-employer");
    expect(resolved?.subjectIds).toEqual(["entity-works", "party-the-contractor"]);
    expect(resolved?.objectIds).toEqual(["object-a"]);
    expect(resolved?.workItemIds).toEqual(["work-item"]);
    expect(resolved?.eventIds).toEqual(["event-handover"]);
    expect(resolved?.programmeIds).toEqual(["programme-base"]);
    expect(resolved?.documentRefIds).toEqual(["doc-contract"]);
  });

  it("keeps distinct reference ids apart when separators differ", () => {
    const inOneClaim = resolve([claimOn("a six-week delay", { subjectIds: ["Item 1", "item-1"] })])
      .claims[0];
    expect(inOneClaim?.subjectIds).toHaveLength(2);
    expect(new Set(inOneClaim?.subjectIds).size).toBe(2);

    const acrossClaims = resolve([
      claimOn("a six-week delay", { subjectIds: ["Item 1"] }),
      claimOn("1,250,000 USD", { subjectIds: ["item-1"] }),
    ]);
    const subjectIds = acrossClaims.claims.flatMap((claim) => claim.subjectIds);
    expect(subjectIds).toHaveLength(2);
    expect(new Set(subjectIds).size).toBe(2);
  });

  it("does not conflate a party label with a non-party reference id", () => {
    const resolved = resolve([
      claimOn("a six-week delay", {
        speaker: { id: "party-contractor", name: "The Contractor" },
        subjectIds: ["The Contractor", "party-contractor"],
      }),
    ]).claims[0];
    expect(resolved?.subjectIds).toEqual(["the-contractor", "party-the-contractor"]);
  });

  it("keeps party canonical ids distinct for labels that normalise to the same text", () => {
    const resolved = resolve([
      claimOn("a six-week delay", {
        speaker: { id: "speaker-1", name: "A B" },
      }),
      claimOn("1,250,000 USD", {
        speaker: { id: "speaker-2", name: "A-B" },
      }),
    ]);
    const ids = resolved.claims.map((claim) => claim.speaker.id);
    expect(new Set(ids).size).toBe(2);
    expect(ids.every((id) => id.startsWith("party-a-b"))).toBe(true);
  });

  it("unifies one entity across batches with different labels and ids for C1 and C4", () => {
    const first = claimOn("a six-week delay", {
      speaker: { id: "party-contractor", name: "The Contractor" },
      subjectIds: ["party-contractor"],
      predicate: { text: "the works were delayed" },
    });
    const second = claimOn("1,250,000 USD", {
      speaker: { id: "batch-2-contractor", name: "the contractor" },
      subjectIds: ["batch-2-contractor"],
      predicate: { text: "the works were delayed" },
    });
    const resolved = resolve([first, second]);
    expect(resolved.claims).toHaveLength(2);
    expect(new Set(resolved.claims.map((claim) => claim.speaker.id)).size).toBe(1);
    expect(new Set(resolved.claims.flatMap((claim) => claim.subjectIds)).size).toBe(1);

    const normalised = normaliseClaims(resolved.claims);
    const aliases = buildAliasIndex(collectAliasEntries(resolved.claims));
    const indices = buildIndices(normalised);
    const retrieved = retrieveCandidates({ indices, aliases, maxPerSubject: 400 });
    expect(retrieved.perCheck.C1).toBe(1);
    expect(retrieved.perCheck.C4).toBe(1);
  });

  it("keys attribution on canonical party ids across renamed aliases", () => {
    const first = claimOn("a six-week delay", {
      speaker: { id: "party-contractor", name: "The Contractor" },
      attributedTo: { id: "party-employer", name: "The Employer" },
      predicate: { text: "the delay" },
    });
    const second = claimOn("1,250,000 USD", {
      speaker: { id: "batch-2-contractor", name: "the contractor" },
      attributedTo: { id: "batch-2-employer", name: "the employer" },
      predicate: { text: "the delay" },
    });
    const resolved = resolve([first, second]);
    expect(resolved.claims).toHaveLength(2);
    expect(new Set(resolved.claims.map((claim) => claim.speaker.id)).size).toBe(1);
    expect(new Set(resolved.claims.map((claim) => claim.attributedTo?.id)).size).toBe(1);
    expect(new Set(resolved.claims.map((claim) => claim.speaker.name)).size).toBe(2);
    expect(attributionKey(resolved.claims[0]!)).toBe(attributionKey(resolved.claims[1]!));
  });

  it("matches the evidence validator on distinct, ordered claims", () => {
    const claims = [claimOn("a six-week delay"), claimOn("1,250,000 USD")];
    const viaResolver = resolve(claims);
    const viaValidator = validateEvidence({
      documentId: "doc-1",
      text: TEXT,
      claims: viaResolver.claims,
    });
    expect(viaValidator).toEqual(viaResolver);
  });
});
