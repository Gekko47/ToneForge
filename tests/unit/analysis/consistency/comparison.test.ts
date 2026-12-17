import { describe, expect, it } from "vitest";
import { MockAdapter } from "../../../../src/ai/providers/mockAdapter";
import {
  buildClaimPairDiff,
  compareValues,
  compareDatesByRole,
  type ClaimPairDiff,
} from "../../../../src/analysis/consistency/comparison/claimPairDiff";
import {
  resolveCandidate,
  runComparabilityGates,
} from "../../../../src/analysis/consistency/comparison/deterministicEvaluationResolver";
import {
  buildEvaluationVector,
  deriveDOutcome,
} from "../../../../src/analysis/consistency/comparison/dDerivation";
import {
  runPreModelGates,
  runPostModelGates,
} from "../../../../src/analysis/consistency/comparison/hardGates";
import {
  EVALUATION_PROFILES,
  evaluationProfile,
} from "../../../../src/analysis/consistency/comparison/evaluationProfiles";
import { ContextRequestSchema } from "../../../../src/analysis/consistency/contracts/plan";
import type { ExpertReportClaim } from "../../../../src/analysis/consistency/contracts";
import {
  buildExtractionBatches,
  extractClaims,
  resolveCanonicalClaims,
} from "../../../../src/analysis/consistency/extraction";
import {
  buildAliasIndex,
  collectAliasEntries,
  normaliseClaims,
  type NormalisedClaim,
} from "../../../../src/analysis/consistency/normalisation";
import { buildIndices } from "../../../../src/analysis/consistency/indices";
import { retrieveCandidates } from "../../../../src/analysis/consistency/candidates";
import { claim } from "../../../../tests/fixtures/consistencyClaims";

function normalisedClaim(
  overrides: Partial<ExpertReportClaim> & { dates?: NormalisedClaim["dates"] } = {},
): NormalisedClaim {
  const { dates, ...claimOverrides } = overrides;
  const c = claim(claimOverrides);
  return {
    claim: c,
    values: c.values.map((v: (typeof c.values)[0]) => ({
      ...v,
      normalized: v.normalized ?? Number(v.raw.replace(/[,\s]/g, "")),
    })),
    dates: dates ?? [],
    durationDays: null,
  };
}

function evidenceLess(overrides: Partial<ExpertReportClaim> = {}): NormalisedClaim {
  const base = normalisedClaim(overrides);
  // ponytail: ExpertReportClaimSchema requires evidence; stripping it simulates defensive gate input.
  return {
    ...base,
    claim: { ...base.claim, evidence: undefined } as unknown as ExpertReportClaim,
  };
}

describe("R4 comparison: ClaimPairDiff", () => {
  it("builds a diff with matches, differences, and unknowns", () => {
    const left = normalisedClaim({
      id: "c-1",
      subjectIds: ["entity-works"],
      eventIds: ["event-handover"],
      programmeIds: ["prog-1"],
      values: [{ raw: "42", normalized: 42, unit: "days" }],
      scope: { kind: "universal" },
      adoptionStatus: "author_opinion",
    });
    const right = normalisedClaim({
      id: "c-2",
      subjectIds: ["entity-works"],
      eventIds: ["event-handover"],
      programmeIds: ["prog-1"],
      values: [{ raw: "42", normalized: 42, unit: "days" }],
      scope: { kind: "universal" },
      adoptionStatus: "author_opinion",
    });

    const diff = buildClaimPairDiff(left.claim, right.claim);

    expect(diff.matches.length).toBeGreaterThan(0);
    expect(diff.differences.length).toBe(0);
    expect(diff.unknowns.length).toBeGreaterThanOrEqual(0);
  });

  it("detects value differences", () => {
    const left = normalisedClaim({
      id: "c-1",
      values: [{ raw: "42", normalized: 42, unit: "days" }],
    });
    const right = normalisedClaim({
      id: "c-2",
      values: [{ raw: "37", normalized: 37, unit: "days" }],
    });

    const diff = buildClaimPairDiff(left.claim, right.claim);
    const valueDiff = diff.differences.find((d) => d.field === "value");
    expect(valueDiff).toBeDefined();
    expect(valueDiff?.left).toBe("42");
    expect(valueDiff?.right).toBe("37");
  });

  it("detects entity mismatches", () => {
    const left = normalisedClaim({ id: "c-1", subjectIds: ["entity-a"] });
    const right = normalisedClaim({ id: "c-2", subjectIds: ["entity-b"] });

    const diff = buildClaimPairDiff(left.claim, right.claim);
    const entityDiff = diff.differences.find((d) => d.field === "entity");
    expect(entityDiff).toBeDefined();
  });

  it("compares programme context type and identifier", () => {
    const left = normalisedClaim({
      id: "c-1",
      programme: { type: "accepted_baseline", identifier: "P-001", revision: "Rev C" },
    });
    const right = normalisedClaim({
      id: "c-2",
      programme: { type: "recovery", identifier: "P-001", revision: "Rev C" },
    });

    const diff = buildClaimPairDiff(left.claim, right.claim);
    const programmeDiff = diff.differences.find((d) => d.field === "programmeContext");
    expect(programmeDiff).toBeDefined();
    expect(programmeDiff?.left).toContain("accepted_baseline");
    expect(programmeDiff?.right).toContain("recovery");
  });

  it("compareValues handles unit conversion", () => {
    const left = { raw: "1", normalized: 1, unit: "km" };
    const right = { raw: "1000", normalized: 1000, unit: "m" };
    expect(compareValues(left, right)).toBe("same");
  });

  it("compareValues detects incompatible units", () => {
    const left = { raw: "1", normalized: 1, unit: "kg" };
    const right = { raw: "1000", normalized: 1000, unit: "m" };
    expect(compareValues(left, right)).toBe("incomparable");
  });

  it("compareDatesByRole handles coarse vs precise", () => {
    const left = {
      raw: "March 2026",
      iso: "2026-03-00",
      year: 2026,
      month: 3,
      day: 0,
      coarse: true,
    };
    const right = {
      raw: "4 March 2026",
      iso: "2026-03-04",
      year: 2026,
      month: 3,
      day: 4,
      coarse: false,
    };
    expect(compareDatesByRole(left, right)).toBe("incomparable");
  });
});

describe("R4 comparison: deterministicEvaluationResolver", () => {
  it("resolves a candidate with two identical claims as consistent", () => {
    const left = normalisedClaim({
      id: "c-1",
      subjectIds: ["entity-works"],
      eventIds: ["event-handover"],
      programmeIds: ["prog-1"],
      values: [{ raw: "42", normalized: 42, unit: "days" }],
      scope: { kind: "universal" },
      adoptionStatus: "author_opinion",
      evidence: {
        documentId: "doc-1",
        sectionPath: [],
        paragraphId: "p-1",
        startOffset: 0,
        endOffset: 10,
        exactText: "text 1",
        evidenceHash: "hash1",
      },
      evidenceBasis: [{ anchorId: "anchor-1", role: "primary" }],
    });
    const right = normalisedClaim({
      id: "c-2",
      subjectIds: ["entity-works"],
      eventIds: ["event-handover"],
      programmeIds: ["prog-1"],
      values: [{ raw: "42", normalized: 42, unit: "days" }],
      scope: { kind: "universal" },
      adoptionStatus: "author_opinion",
      evidence: {
        documentId: "doc-1",
        sectionPath: [],
        paragraphId: "p-1",
        startOffset: 0,
        endOffset: 10,
        exactText: "text 2",
        evidenceHash: "hash2",
      },
      evidenceBasis: [{ anchorId: "anchor-2", role: "primary" }],
    });

    const candidate = {
      id: "C2-0001",
      checkId: "C2" as const,
      subject: { kind: "entity" as const, name: "entity-works", aliases: [] },
      fingerprint: "test",
      claimIds: ["c-1", "c-2"],
      retrieval: {
        reasonCodes: [],
        sharedEntityIds: [],
        sharedEventIds: [],
        sharedProgrammeIds: [],
        sharedMetricIds: [],
      },
      evidenceIds: [],
      state: "pending" as const,
    };

    const resolution = resolveCandidate(candidate, [left, right]);

    expect(resolution.state).toBe("consistent");
    expect(resolution.reasonCodes).toContain("equivalent-values-no-differences");
    expect(resolution.diff).not.toBeNull();
    expect(resolution.answers.length).toBeGreaterThan(0);
  });

  it("classifies a candidate with value difference as conflict", () => {
    const left = normalisedClaim({
      id: "c-1",
      subjectIds: ["entity-works"],
      values: [{ raw: "42", normalized: 42, unit: "days" }],
      evidence: {
        documentId: "doc-1",
        sectionPath: [],
        paragraphId: "p-1",
        startOffset: 0,
        endOffset: 10,
        exactText: "text 1",
        evidenceHash: "hash1",
      },
      evidenceBasis: [{ anchorId: "anchor-1", role: "primary" }],
    });
    const right = normalisedClaim({
      id: "c-2",
      subjectIds: ["entity-works"],
      values: [{ raw: "37", normalized: 37, unit: "days" }],
      evidence: {
        documentId: "doc-1",
        sectionPath: [],
        paragraphId: "p-1",
        startOffset: 0,
        endOffset: 10,
        exactText: "text 2",
        evidenceHash: "hash2",
      },
      evidenceBasis: [{ anchorId: "anchor-2", role: "primary" }],
    });

    const candidate = {
      id: "C2-0001",
      checkId: "C2" as const,
      subject: { kind: "entity" as const, name: "entity-works", aliases: [] },
      fingerprint: "test",
      claimIds: ["c-1", "c-2"],
      retrieval: {
        reasonCodes: [],
        sharedEntityIds: [],
        sharedEventIds: [],
        sharedProgrammeIds: [],
        sharedMetricIds: [],
      },
      evidenceIds: [],
      state: "pending" as const,
    };

    const resolution = resolveCandidate(candidate, [left, right]);

    expect(resolution.state).toBe("conflict");
    expect(resolution.reasonCodes.some((r) => r.includes("substantive-conflict"))).toBe(true);
    expect(resolution.reasonCodes).toContain("substantive-conflict-proven");
  });

  it("classifies a candidate with different scenarios as not_comparable", () => {
    const left = normalisedClaim({
      id: "c-1",
      subjectIds: ["entity-works"],
      scenario: { type: "primary" },
      evidence: {
        documentId: "doc-1",
        sectionPath: [],
        paragraphId: "p-1",
        startOffset: 0,
        endOffset: 10,
        exactText: "text 1",
        evidenceHash: "hash1",
      },
    });
    const right = normalisedClaim({
      id: "c-2",
      subjectIds: ["entity-works"],
      scenario: { type: "alternative" },
      evidence: {
        documentId: "doc-1",
        sectionPath: [],
        paragraphId: "p-1",
        startOffset: 0,
        endOffset: 10,
        exactText: "text 2",
        evidenceHash: "hash2",
      },
    });

    const candidate = {
      id: "C2-0001",
      checkId: "C2" as const,
      subject: { kind: "entity" as const, name: "entity-works", aliases: [] },
      fingerprint: "test",
      claimIds: ["c-1", "c-2"],
      retrieval: {
        reasonCodes: [],
        sharedEntityIds: [],
        sharedEventIds: [],
        sharedProgrammeIds: [],
        sharedMetricIds: [],
      },
      evidenceIds: [],
      state: "pending" as const,
    };

    const resolution = resolveCandidate(candidate, [left, right]);

    expect(resolution.state).toBe("not_comparable");
    expect(resolution.reasonCodes.some((r) => r.includes("different-scenario"))).toBe(true);
  });

  it("classifies a candidate with insufficient claims as not_comparable", () => {
    const left = normalisedClaim({ id: "c-1" });

    const candidate = {
      id: "C2-0001",
      checkId: "C2" as const,
      subject: { kind: "entity" as const, name: "entity-works", aliases: [] },
      fingerprint: "test",
      claimIds: ["c-1"],
      retrieval: {
        reasonCodes: [],
        sharedEntityIds: [],
        sharedEventIds: [],
        sharedProgrammeIds: [],
        sharedMetricIds: [],
      },
      evidenceIds: [],
      state: "pending" as const,
    };

    const resolution = resolveCandidate(candidate, [left]);

    expect(resolution.state).toBe("not_comparable");
    expect(resolution.reasonCodes).toContain("insufficient-claims");
  });

  it("runComparabilityGates returns not_comparable for different scenarios", () => {
    const left = normalisedClaim({
      id: "c-1",
      scenario: { type: "primary" },
    });
    const right = normalisedClaim({
      id: "c-2",
      scenario: { type: "alternative" },
    });

    const diff: ClaimPairDiff = { matches: [], differences: [], unknowns: [] };
    const result = runComparabilityGates([left, right], "C2", diff);

    expect(result).not.toBeNull();
    expect(result?.state).toBe("not_comparable");
    expect(result?.reasonCodes.some((r) => r.includes("different-scenario"))).toBe(true);
  });

  it("compares every shared temporal role, not only the first", () => {
    const sameEventDate = {
      raw: "1 April 2026",
      iso: "2026-04-01",
      year: 2026,
      month: 4,
      day: 1,
      coarse: false,
    };
    const left = normalisedClaim({
      id: "c-1",
      subjectIds: ["entity-works"],
      dates: [
        { role: "eventDate", date: sameEventDate },
        {
          role: "reportingDate",
          date: {
            raw: "1 May 2026",
            iso: "2026-05-01",
            year: 2026,
            month: 5,
            day: 1,
            coarse: false,
          },
        },
      ],
    });
    const right = normalisedClaim({
      id: "c-2",
      subjectIds: ["entity-works"],
      dates: [
        { role: "eventDate", date: sameEventDate },
        {
          role: "reportingDate",
          date: {
            raw: "1 June 2026",
            iso: "2026-06-01",
            year: 2026,
            month: 6,
            day: 1,
            coarse: false,
          },
        },
      ],
    });

    const candidate = {
      id: "C3-0001",
      checkId: "C3" as const,
      subject: { kind: "event" as const, description: "event-handover" },
      fingerprint: "test",
      claimIds: ["c-1", "c-2"],
      retrieval: {
        reasonCodes: [],
        sharedEntityIds: [],
        sharedEventIds: [],
        sharedProgrammeIds: [],
        sharedMetricIds: [],
      },
      evidenceIds: [],
      state: "pending" as const,
    };

    const resolution = resolveCandidate(candidate, [left, right]);
    const temporal = resolution.answers.find((a) => a.question === "E-TEMPORAL-COMPARABLE");
    // The event dates agree, but the reporting dates conflict. Comparing only
    // the first shared role would have reported the facet as comparable.
    expect(temporal?.holds).toBe(false);
  });

  it("compares every value pair, not only the first", () => {
    const left = normalisedClaim({
      id: "c-1",
      subjectIds: ["entity-works"],
      values: [
        { raw: "100 days", normalized: 100, unit: "days" },
        { raw: "5 kg", normalized: 5, unit: "kg" },
      ],
    });
    const right = normalisedClaim({
      id: "c-2",
      subjectIds: ["entity-works"],
      values: [
        { raw: "100 days", normalized: 100, unit: "days" },
        { raw: "7 kg", normalized: 7, unit: "kg" },
      ],
    });

    const candidate = {
      id: "C2-0001",
      checkId: "C2" as const,
      subject: { kind: "entity" as const, name: "entity-works", aliases: [] },
      fingerprint: "test",
      claimIds: ["c-1", "c-2"],
      retrieval: {
        reasonCodes: [],
        sharedEntityIds: [],
        sharedEventIds: [],
        sharedProgrammeIds: [],
        sharedMetricIds: [],
      },
      evidenceIds: [],
      state: "pending" as const,
    };

    const resolution = resolveCandidate(candidate, [left, right]);
    const value = resolution.answers.find((a) => a.question === "E-VALUE-INCOMPATIBLE");
    // The first values agree, but the second pair differs. Comparing only the
    // first value would have reported the facet as equivalent.
    expect(value?.holds).toBe(true);
  });
});

describe("R4 comparison: hardGates", () => {
  it("runPreModelGates blocks different scenarios", () => {
    const left = normalisedClaim({
      id: "c-1",
      scenario: { type: "primary" },
    });
    const right = normalisedClaim({
      id: "c-2",
      scenario: { type: "alternative" },
    });

    const diff: ClaimPairDiff = { matches: [], differences: [], unknowns: [] };
    const result = runPreModelGates([left, right], "C2", diff);

    expect(result.proceedToModel).toBe(false);
    expect(result.state).toBe("not_comparable");
    expect(result.reasonCodes.some((r) => r.includes("different-scenario"))).toBe(true);
  });

  it("runPreModelGates blocks different attribution domains", () => {
    const left = normalisedClaim({
      id: "c-1",
      speaker: { id: "p-1", name: "Expert A" },
      evidence: {
        documentId: "doc-1",
        sectionPath: [],
        paragraphId: "p-1",
        startOffset: 0,
        endOffset: 10,
        exactText: "text 1",
        evidenceHash: "hash1",
      },
    });
    const right = normalisedClaim({
      id: "c-2",
      speaker: { id: "p-2", name: "Expert B" },
      evidence: {
        documentId: "doc-1",
        sectionPath: [],
        paragraphId: "p-1",
        startOffset: 0,
        endOffset: 10,
        exactText: "text 2",
        evidenceHash: "hash2",
      },
    });

    const diff: ClaimPairDiff = { matches: [], differences: [], unknowns: [] };
    const result = runPreModelGates([left, right], "C2", diff);

    expect(result.proceedToModel).toBe(false);
    expect(result.state).toBe("not_comparable");
    expect(result.reasonCodes).toContain("different-attribution-domain");
  });

  it("runPreModelGates blocks forecast vs actual", () => {
    const left = normalisedClaim({
      id: "c-1",
      temporal: {
        forecastDate: {
          raw: "2026-03-01",
          iso: "2026-03-01",
          year: 2026,
          month: 3,
          day: 1,
          coarse: false,
        },
      },
      evidence: {
        documentId: "doc-1",
        sectionPath: [],
        paragraphId: "p-1",
        startOffset: 0,
        endOffset: 10,
        exactText: "forecast text",
        evidenceHash: "hash1",
      },
      evidenceBasis: [{ anchorId: "anchor-1", role: "primary" }],
      dates: [
        {
          role: "forecastDate",
          date: {
            raw: "2026-03-01",
            iso: "2026-03-01",
            year: 2026,
            month: 3,
            day: 1,
            coarse: false,
          },
        },
      ],
    });

    const right = normalisedClaim({
      id: "c-2",
      temporal: {
        dataDate: {
          raw: "2026-03-01",
          iso: "2026-03-01",
          year: 2026,
          month: 3,
          day: 1,
          coarse: false,
        },
      },
      evidence: {
        documentId: "doc-1",
        sectionPath: [],
        paragraphId: "p-1",
        startOffset: 0,
        endOffset: 10,
        exactText: "data text",
        evidenceHash: "hash2",
      },
      evidenceBasis: [{ anchorId: "anchor-2", role: "primary" }],
      dates: [
        {
          role: "dataDate",
          date: {
            raw: "2026-03-01",
            iso: "2026-03-01",
            year: 2026,
            month: 3,
            day: 1,
            coarse: false,
          },
        },
      ],
    });

    const diff: ClaimPairDiff = { matches: [], differences: [], unknowns: [] };
    const result = runPreModelGates([left, right], "C2", diff);

    expect(result.proceedToModel).toBe(false);
    expect(result.state).toBe("not_comparable");
    expect(result.reasonCodes).toContain("forecast-vs-actual");
  });

  it("runPostModelGates rejects model answers that contradict proven facts", () => {
    const deterministicAnswers = [
      { question: "E-VALUE-INCOMPATIBLE", holds: false, reason: "values are equivalent" },
    ];
    const modelAnswers = [
      { question: "E-VALUE-INCOMPATIBLE", holds: true, reason: "model thinks they differ" },
    ];

    const result = runPostModelGates(
      [
        normalisedClaim({
          id: "c-1",
          evidence: {
            documentId: "doc-1",
            sectionPath: [],
            paragraphId: "p-1",
            startOffset: 0,
            endOffset: 10,
            exactText: "text 1",
            evidenceHash: "hash1",
          },
        }),
        normalisedClaim({
          id: "c-2",
          evidence: {
            documentId: "doc-1",
            sectionPath: [],
            paragraphId: "p-1",
            startOffset: 0,
            endOffset: 10,
            exactText: "text 2",
            evidenceHash: "hash2",
          },
        }),
      ],
      "C2",
      modelAnswers,
      deterministicAnswers,
    );

    expect(result.accept).toBe(false);
    expect(result.overrideState).toBe("consistent");
    expect(result.reasonCodes).toContain("model-contradicts-proven:E-VALUE-INCOMPATIBLE");
  });

  it("runPostModelGates accepts model answers that agree with proven facts", () => {
    const deterministicAnswers = [
      { question: "E-VALUE-INCOMPATIBLE", holds: false, reason: "values are equivalent" },
    ];
    const modelAnswers = [
      {
        question: "E-VALUE-INCOMPATIBLE",
        holds: false,
        reason: "model agrees they are equivalent",
      },
    ];

    const result = runPostModelGates(
      [
        normalisedClaim({
          id: "c-1",
          evidence: {
            documentId: "doc-1",
            sectionPath: [],
            paragraphId: "p-1",
            startOffset: 0,
            endOffset: 10,
            exactText: "text 1",
            evidenceHash: "hash1",
          },
        }),
        normalisedClaim({
          id: "c-2",
          evidence: {
            documentId: "doc-1",
            sectionPath: [],
            paragraphId: "p-1",
            startOffset: 0,
            endOffset: 10,
            exactText: "text 2",
            evidenceHash: "hash2",
          },
        }),
      ],
      "C2",
      modelAnswers,
      deterministicAnswers,
    );

    expect(result.accept).toBe(true);
  });
});

describe("R4 comparison: evaluationProfiles", () => {
  it("has a profile for every check C1-C10", () => {
    const checkIds = ["C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8", "C9", "C10"] as const;
    for (const checkId of checkIds) {
      const profile = evaluationProfile(checkId);
      expect(profile.checkId).toBe(checkId);
      expect(profile.requiredFacts.length).toBeGreaterThan(0);
      expect(profile.relevantEQuestions.length).toBeGreaterThan(0);
      expect(profile.hardGates.length).toBeGreaterThan(0);
      expect(typeof profile.deriveDOutcome).toBe("function");
      expect(profile.allowedContextRequests.length).toBeGreaterThan(0);
      expect(profile.confidenceProfile.version).toBeDefined();
      expect(profile.confidenceProfile.reviewThreshold).toBeGreaterThan(0);
      expect(profile.confidenceProfile.presentationThreshold).toBeGreaterThan(
        profile.confidenceProfile.reviewThreshold,
      );
    }
  });

  it("C2 profile derives D-DIFFERENT-PERIOD when periods differ", () => {
    const profile = evaluationProfile("C2");
    const vector = {
      sameSubject: true,
      samePeriod: false,
      sameScenario: true,
      sameBasis: true,
      sameAttribution: true,
      valuesAgree: true,
      unitsCompatible: true,
      qualifiersCompatible: true,
    };
    expect(profile.deriveDOutcome(vector)).toBe("D-DIFFERENT-PERIOD");
  });

  it("C2 profile derives D-CONFLICT when values disagree with compatible units", () => {
    const profile = evaluationProfile("C2");
    const vector = {
      sameSubject: true,
      samePeriod: true,
      sameScenario: true,
      sameBasis: true,
      sameAttribution: true,
      valuesAgree: false,
      unitsCompatible: true,
      qualifiersCompatible: true,
    };
    expect(profile.deriveDOutcome(vector)).toBe("D-CONFLICT");
  });

  it("C10 profile derives D-DIFFERENT-SCOPE when scope differs", () => {
    const profile = evaluationProfile("C10");
    const vector = {
      sameSubject: true,
      sameScope: false,
      qualifiersCompatible: true,
    };
    expect(profile.deriveDOutcome(vector)).toBe("D-DIFFERENT-SCOPE");
  });

  it("every profile's allowedContextRequests uses the plan vocabulary", () => {
    Object.values(EVALUATION_PROFILES).forEach((profile) => {
      profile.allowedContextRequests.forEach((kind) => {
        expect(ContextRequestSchema.options).toContain(kind);
      });
    });
  });
});

function candidateFor(
  checkId: "C1" | "C2" | "C3" | "C6" | "C8" | "C9" | "C10",
  claimIds: readonly string[],
) {
  return {
    id: `${checkId}-0001`,
    checkId,
    subject: { kind: "entity" as const, name: "entity-works", aliases: [] },
    fingerprint: "test",
    claimIds: [...claimIds],
    retrieval: {
      reasonCodes: [],
      sharedEntityIds: [],
      sharedEventIds: [],
      sharedProgrammeIds: [],
      sharedMetricIds: [],
    },
    evidenceIds: [],
    state: "pending" as const,
  };
}

describe("S11b comparison fixes", () => {
  it("compares currency-only and unitless values directly", () => {
    expect(
      compareValues(
        { raw: "1,250,000 USD", normalized: 1250000, currency: "USD" },
        { raw: "1250000 USD", normalized: 1250000, currency: "USD" },
      ),
    ).toBe("same");
    expect(
      compareValues(
        { raw: "1,250,000 USD", normalized: 1250000, currency: "USD" },
        { raw: "1,250,000 EUR", normalized: 1250000, currency: "EUR" },
      ),
    ).toBe("incomparable");
    expect(
      compareValues(
        { raw: "12%", normalized: 12, unit: "%" },
        { raw: "12%", normalized: 12, unit: "%" },
      ),
    ).toBe("same");
    expect(
      compareValues(
        { raw: "3", normalized: 3, unit: "count" },
        { raw: "4", normalized: 4, unit: "count" },
      ),
    ).toBe("differs");
    expect(compareValues({ raw: "5", normalized: 5 }, { raw: "5", normalized: 5 })).toBe("same");
  });

  it("treats one-sided currency as incomparable for identical units", () => {
    expect(
      compareValues(
        { raw: "1,250,000 USD", normalized: 1250000, currency: "USD" },
        { raw: "1,250,000", normalized: 1250000 },
      ),
    ).toBe("incomparable");
    expect(
      compareValues(
        { raw: "1,250,000 USD", normalized: 1250000, currency: "USD", unit: "days" },
        { raw: "1,250,000", normalized: 1250000, unit: "days" },
      ),
    ).toBe("incomparable");
  });

  it("builds the diff and E-answer from normalised values, not raw claims", () => {
    const rawLeft = claim({
      id: "c-1",
      subjectIds: ["entity-works"],
      predicate: { text: "distance" },
      values: [{ raw: "1 km" }],
    });
    const rawRight = claim({
      id: "c-2",
      subjectIds: ["entity-works"],
      predicate: { text: "distance" },
      values: [{ raw: "1000 m" }],
    });
    const [left, right] = normaliseClaims([rawLeft, rawRight]);

    const diff = buildClaimPairDiff(left!.claim, right!.claim, left!.values, right!.values);
    expect(diff.differences.find((d) => d.field === "unit")).toBeUndefined();
    expect(diff.differences.find((d) => d.field === "value")).toBeUndefined();

    const resolution = resolveCandidate(candidateFor("C6", ["c-1", "c-2"]), [left!, right!]);
    const valueAnswer = resolution.answers.find((a) => a.question === "E-VALUE-INCOMPATIBLE");
    expect(valueAnswer?.holds).toBe(false);
  });

  it("compares every claim pair in a multi-claim candidate", () => {
    const claims = [
      normalisedClaim({
        id: "c-1",
        subjectIds: ["entity-works"],
        values: [{ raw: "10", normalized: 10, unit: "days" }],
      }),
      normalisedClaim({
        id: "c-2",
        subjectIds: ["entity-works"],
        values: [{ raw: "10", normalized: 10, unit: "days" }],
      }),
      normalisedClaim({
        id: "c-3",
        subjectIds: ["entity-works"],
        values: [{ raw: "20", normalized: 20, unit: "days" }],
      }),
    ];
    const resolution = resolveCandidate(candidateFor("C2", ["c-1", "c-2", "c-3"]), claims);
    expect(resolution.state).toBe("conflict");
    expect(resolution.comparisonCount).toBe(3);
    expect(resolution.pairClaimIds).toEqual(["c-1", "c-3"]);
    expect(resolution.diff?.differences.some((d) => d.field === "value")).toBe(true);
  });

  it("routes C1 definition incompatibility to the model", () => {
    const left = normalisedClaim({
      id: "c-1",
      subjectIds: ["entity-works"],
      predicate: { text: "handover means completion" },
    });
    const right = normalisedClaim({
      id: "c-2",
      subjectIds: ["entity-works"],
      predicate: { text: "handover means completion" },
    });
    const resolution = resolveCandidate(candidateFor("C1", ["c-1", "c-2"]), [left, right]);
    expect(resolution.state).toBe("unresolved");
    expect(resolution.reasonCodes).toContain("unresolved:E-DEFINITION-INCOMPATIBLE");
    expect(resolution.unresolved.map((u) => u.question)).toContain("E-DEFINITION-INCOMPATIBLE");
  });

  it("aligns the unresolved-source-evidence gate with the primary evidence anchor end-to-end", async () => {
    const document = {
      revision: "doc-r2",
      text: "## Quantum\n\nThe delay is 10 days.\n\nThe delay is 15 days.",
      sections: ["Quantum"],
    };
    const rawClaims = [
      {
        claimClass: "FACT_ASSERTION",
        predicate: "the delay duration",
        speaker: { id: "party-contractor", name: "The Contractor" },
        adoptionStatus: "author_opinion",
        polarity: "positive",
        subjectIds: ["entity-works"],
        scope: { kind: "universal" },
        values: [{ raw: "10 days" }],
        evidence: { paragraphId: "p-1-0", exactText: "10 days" },
      },
      {
        claimClass: "FACT_ASSERTION",
        predicate: "the delay duration",
        speaker: { id: "party-contractor", name: "The Contractor" },
        adoptionStatus: "author_opinion",
        polarity: "positive",
        subjectIds: ["entity-works"],
        scope: { kind: "universal" },
        values: [{ raw: "15 days" }],
        evidence: { paragraphId: "p-1-1", exactText: "15 days" },
      },
    ];
    const provider = new MockAdapter({
      responses: { Quantum: JSON.stringify({ claims: rawClaims }) },
    });
    const extracted = await extractClaims(
      provider,
      buildExtractionBatches(document),
      { documentId: document.revision, text: document.text, reviewSessionId: document.revision },
      { baseDelayMs: 0, maxDelayMs: 0 },
    );
    expect(extracted.claims).toHaveLength(2);
    const resolved = resolveCanonicalClaims({
      documentId: document.revision,
      text: document.text,
      claims: extracted.claims,
    });
    const normalised = normaliseClaims(resolved.claims);
    const aliases = buildAliasIndex(collectAliasEntries(resolved.claims));
    const retrieved = retrieveCandidates({
      indices: buildIndices(normalised),
      aliases,
      maxPerSubject: 400,
    });
    const c2 = retrieved.candidates.find((candidate) => candidate.checkId === "C2");
    expect(c2).toBeDefined();
    const resolution = resolveCandidate(c2!, normalised);
    expect(resolution.reasonCodes).not.toContain("unresolved-source-evidence");
    const gate = runPreModelGates(
      normalised,
      "C2",
      resolution.diff ?? { matches: [], differences: [], unknowns: [] },
    );
    expect(gate.reasonCodes).not.toContain("unresolved-source-evidence");
  });

  it("includes programme context in the programme-basis E-answer and gate", () => {
    const left = normalisedClaim({
      id: "c-1",
      subjectIds: ["entity-works"],
      programmeIds: ["prog-1"],
      programme: { type: "accepted_baseline", identifier: "P-001", revision: "Rev C" },
      values: [{ raw: "10", normalized: 10, unit: "days" }],
    });
    const right = normalisedClaim({
      id: "c-2",
      subjectIds: ["entity-works"],
      programmeIds: ["prog-1"],
      programme: { type: "recovery", identifier: "P-001", revision: "Rev C" },
      values: [{ raw: "10", normalized: 10, unit: "days" }],
    });
    const resolution = resolveCandidate(candidateFor("C2", ["c-1", "c-2"]), [left, right]);
    const programmeAnswer = resolution.answers.find((a) => a.question === "E-PROGRAMME-BASIS-SAME");
    expect(programmeAnswer?.holds).toBe(false);
    expect(programmeAnswer?.reason).toContain("programme contexts differ");
    expect(resolution.state).toBe("not_comparable");
    expect(resolution.reasonCodes).toContain("different-programme-basis");

    const vector = buildEvaluationVector(resolution.answers, []);
    expect(vector.sameProgrammeBasis).toBe(false);
    expect(deriveDOutcome("C2", vector)).toBe("D-DIFFERENT-PROGRAMME-BASIS");
  });

  it("does not treat both-role date presence as forecast-vs-actual", () => {
    const date = (raw: string, iso: string) => ({
      raw,
      iso,
      year: 2026,
      month: 3,
      day: 1,
      coarse: false,
    });
    const bothDates = {
      forecastDate: date("2026-03-01", "2026-03-01"),
      dataDate: date("2026-03-01", "2026-03-01"),
    };
    const left = normalisedClaim({
      id: "c-1",
      subjectIds: ["entity-works"],
      temporal: bothDates,
      modality: "assertion",
      evidenceBasis: [{ anchorId: "anchor-1", role: "primary" }],
    });
    const right = normalisedClaim({
      id: "c-2",
      subjectIds: ["entity-works"],
      temporal: bothDates,
      modality: "assertion",
      evidenceBasis: [{ anchorId: "anchor-2", role: "primary" }],
    });
    const diff: ClaimPairDiff = { matches: [], differences: [], unknowns: [] };
    const gate = runPreModelGates([left, right], "C2", diff);
    expect(gate.proceedToModel).toBe(true);

    const forecastLeft = normalisedClaim({
      id: "c-1",
      subjectIds: ["entity-works"],
      temporal: bothDates,
      modality: "forecast",
      evidenceBasis: [{ anchorId: "anchor-1", role: "primary" }],
    });
    const blocked = runPreModelGates([forecastLeft, right], "C2", diff);
    expect(blocked.proceedToModel).toBe(false);
    expect(blocked.reasonCodes).toContain("forecast-vs-actual");
  });

  it("classifies claims without evidence as not_comparable via the insufficient-evidence gate", () => {
    // Gate 8 (insufficient-evidence) fires before gate 9 (unresolved-source-evidence) for every
    // profile that lists both, so the unresolved-source-evidence gate is unreachable through
    // resolveCandidate without a production gate-order change.
    const left = evidenceLess({ id: "c-1", subjectIds: ["entity-works"] });
    const right = evidenceLess({ id: "c-2", subjectIds: ["entity-works"] });

    const resolution = resolveCandidate(candidateFor("C2", ["c-1", "c-2"]), [left, right]);

    expect(resolution.state).toBe("not_comparable");
    expect(resolution.reasonCodes).toContain("insufficient-evidence");
  });

  it("classifies C10 claims with matching scope and qualifiers as consistent", () => {
    const left = normalisedClaim({
      id: "c-1",
      subjectIds: ["entity-works"],
      scope: { kind: "universal" },
      qualifiers: [{ text: "approximately" }],
    });
    const right = normalisedClaim({
      id: "c-2",
      subjectIds: ["entity-works"],
      scope: { kind: "universal" },
      qualifiers: [{ text: "approximately" }],
    });

    const resolution = resolveCandidate(candidateFor("C10", ["c-1", "c-2"]), [left, right]);

    expect(resolution.state).toBe("consistent");
    expect(resolution.reasonCodes).toContain("all-questions-answered-no-conflict");
  });
});
