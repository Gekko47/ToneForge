import { describe, expect, it } from "vitest";
import { compileDecisionPlanWithCandidates } from "@/analysis/consistency/decision/DecisionPlanCompiler";
import type { DeterministicResolution } from "@/analysis/consistency/comparison/deterministicEvaluationResolver";
import type { ConsistencyCandidate } from "@/analysis/consistency/contracts";
import { DecisionPlanSchema } from "@/analysis/consistency/contracts/plan";
import { allowedContextRequestsForQuestion } from "@/analysis/consistency/decision/systemOne/SystemOneContextPolicy";
import type { NormalisedClaim } from "@/analysis/consistency/normalisation";
import type { ExpertReportClaim } from "@/analysis/consistency/contracts";
import { claim } from "../../../../fixtures/consistencyClaims";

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

function deterministicResolution(
  overrides: Partial<DeterministicResolution> = {},
): DeterministicResolution {
  return {
    candidateId: "cand-1",
    checkId: "C2",
    diff: { matches: [], differences: [], unknowns: [] },
    answers: [],
    unresolved: [{ question: "E-VALUE-INCOMPATIBLE", reason: "needs model" }],
    state: "unresolved",
    reasonCodes: ["unresolved:E-VALUE-INCOMPATIBLE"],
    ...overrides,
  };
}

function consistencyCandidate(overrides: Partial<ConsistencyCandidate> = {}): ConsistencyCandidate {
  return {
    id: "cand-1",
    checkId: "C2",
    claimIds: ["claim-1", "claim-2"],
    subject: { kind: "unknown", reason: "test" },
    fingerprint: "test-fingerprint",
    state: "pending" as const,
    retrieval: {
      reasonCodes: [],
      sharedEntityIds: [],
      sharedEventIds: [],
      sharedProgrammeIds: [],
      sharedMetricIds: [],
    },
    evidenceIds: [],
    ...overrides,
  };
}

describe("R5 decision: DecisionPlanCompiler", () => {
  it("compiles a plan with unresolved questions", () => {
    const resolutions = [deterministicResolution()];
    const candidates = [consistencyCandidate()];
    const claims = [
      normalisedClaim({ id: "claim-1", values: [{ raw: "10", normalized: 10, unit: "days" }] }),
      normalisedClaim({ id: "claim-2", values: [{ raw: "15", normalized: 15, unit: "days" }] }),
    ];

    const plan = compileDecisionPlanWithCandidates(resolutions, candidates, claims, {
      revision: "doc-1",
      maxQuestions: 60,
      maxExpansions: 20,
      allowUnredacted: false,
    });

    expect(plan.revision).toBe("doc-1");
    expect(plan.questions.length).toBeGreaterThan(0);
    expect(plan.budget.maxQuestions).toBe(60);
    expect(plan.budget.maxExpansions).toBe(20);
    expect(plan.allowUnredacted).toBe(false);
  });

  it("respects maxQuestions budget", () => {
    const resolutions = Array.from({ length: 10 }, (_, i) =>
      deterministicResolution({
        candidateId: `cand-${i}`,
        unresolved: [{ question: "E-VALUE-INCOMPATIBLE", reason: "needs model" }],
      }),
    );
    const candidates = Array.from({ length: 10 }, (_, i) =>
      consistencyCandidate({ id: `cand-${i}`, claimIds: [`claim-${i * 2}`, `claim-${i * 2 + 1}`] }),
    );
    const claims = Array.from({ length: 20 }, (_, i) =>
      normalisedClaim({
        id: `claim-${i}`,
        values: [{ raw: String(i), normalized: i, unit: "days" }],
      }),
    );

    const plan = compileDecisionPlanWithCandidates(resolutions, candidates, claims, {
      revision: "doc-1",
      maxQuestions: 5,
      maxExpansions: 20,
      allowUnredacted: false,
    });

    expect(plan.questions.length).toBeLessThanOrEqual(5);
  });

  it("returns empty questions when no unresolved resolutions", () => {
    const resolutions = [
      {
        ...deterministicResolution(),
        state: "consistent" as const,
        unresolved: [],
      },
    ];
    const candidates = [consistencyCandidate()];
    const claims = [normalisedClaim({ id: "claim-1" }), normalisedClaim({ id: "claim-2" })];

    const plan = compileDecisionPlanWithCandidates(resolutions, candidates, claims, {
      revision: "doc-1",
      maxQuestions: 60,
      maxExpansions: 20,
      allowUnredacted: false,
    });

    expect(plan.questions.length).toBe(0);
  });

  it("includes only relevant E-questions for the check", () => {
    const resolutions = [
      deterministicResolution({
        checkId: "C1",
        unresolved: [{ question: "E-ENTITY-SAME", reason: "needs model" }],
      }),
    ];
    const candidates = [consistencyCandidate({ checkId: "C1" })];
    const claims = [normalisedClaim({ id: "claim-1" }), normalisedClaim({ id: "claim-2" })];

    const plan = compileDecisionPlanWithCandidates(resolutions, candidates, claims, {
      revision: "doc-1",
      maxQuestions: 60,
      maxExpansions: 20,
      allowUnredacted: false,
    });

    // C1 only cares about specific E-questions. Question ids are prefixed with
    // the candidate id, so strip it before comparing to the E-question name.
    for (const q of plan.questions) {
      const eQuestion = q.id.slice(q.id.indexOf(":") + 1);
      expect([
        "E-ENTITY-SAME",
        "E-PREDICATE-COMPARABLE",
        "E-DEFINITION-INCOMPATIBLE",
        "E-EVIDENCE-SUFFICIENT",
        "E-SUBSTANTIVE-CONFLICT",
      ]).toContain(eQuestion);
    }
  });

  it("sets subjectId on each question", () => {
    const resolutions = [deterministicResolution({ candidateId: "cand-123" })];
    const candidates = [consistencyCandidate({ id: "cand-123" })];
    const claims = [normalisedClaim({ id: "claim-1" }), normalisedClaim({ id: "claim-2" })];

    const plan = compileDecisionPlanWithCandidates(resolutions, candidates, claims, {
      revision: "doc-1",
      maxQuestions: 60,
      maxExpansions: 20,
      allowUnredacted: false,
    });

    for (const q of plan.questions) {
      expect(q.subjectId).toBe("cand-123");
    }
  });

  it("projects complete C2 state and omits non-required C1 facets", () => {
    const richClaim = (id: string): NormalisedClaim =>
      normalisedClaim({
        id,
        subjectIds: ["entity-works"],
        eventIds: ["event-completion"],
        programmeIds: ["prog-1"],
        programme: {
          type: "accepted_baseline",
          identifier: "P-001",
          revision: "Rev C",
          dataDate: { raw: "1 April 2026", coarse: false },
        },
        documentRefIds: ["doc-contract"],
        values: [{ raw: "1,250,000 USD", normalized: 1250000, currency: "USD" }],
        quantum: {
          basis: "nominal",
          calculationSources: [],
          gross: 1250000,
          net: 1000000,
          tax: 250000,
          valuationPeriod: {
            start: { raw: "1 January 2026", iso: "2026-01-01", coarse: false },
            end: { raw: "31 March 2026", iso: "2026-03-31", coarse: false },
          },
        },
        delay: {
          affectedActivities: [],
          analysisMethod: "time-impact",
          criticality: "critical",
          concurrency: "none",
          analysisWindow: {
            start: { raw: "1 January 2026", iso: "2026-01-01", coarse: false },
          },
        },
      });
    const claims = [richClaim("claim-1"), richClaim("claim-2")];

    const c2Plan = compileDecisionPlanWithCandidates(
      [
        deterministicResolution({
          checkId: "C2",
          unresolved: [{ question: "E-VALUATION-PERIOD-SAME", reason: "needs model" }],
        }),
      ],
      [consistencyCandidate({ checkId: "C2" })],
      claims,
      { revision: "doc-1", maxQuestions: 60, maxExpansions: 20, allowUnredacted: false },
    );

    expect(DecisionPlanSchema.safeParse(c2Plan).success).toBe(true);
    const c2Left = c2Plan.projectedStates[0]?.left;
    expect(c2Left?.programme?.type).toBe("accepted_baseline");
    expect(c2Left?.programme?.revision).toBe("Rev C");
    expect(c2Left?.programme?.dataDate?.raw).toBe("1 April 2026");
    expect(c2Left?.values[0]?.currency).toBe("USD");
    expect(c2Left?.quantum?.valuationPeriod?.start?.iso).toBe("2026-01-01");
    expect(c2Left?.quantum?.gross).toBe(1250000);
    expect(c2Left?.quantum?.net).toBe(1000000);
    expect(c2Left?.quantum?.tax).toBe(250000);
    expect(c2Left?.delay?.analysisMethod).toBe("time-impact");
    expect(c2Left?.delay?.criticality).toBe("critical");
    expect(c2Left?.delay?.concurrency).toBe("none");
    expect(c2Left?.delay?.analysisWindow?.start?.iso).toBe("2026-01-01");
    expect(c2Left?.documentRefIds).toEqual([]);

    const c1Plan = compileDecisionPlanWithCandidates(
      [
        deterministicResolution({
          checkId: "C1",
          unresolved: [{ question: "E-DEFINITION-INCOMPATIBLE", reason: "needs model" }],
        }),
      ],
      [consistencyCandidate({ checkId: "C1" })],
      claims,
      { revision: "doc-1", maxQuestions: 60, maxExpansions: 20, allowUnredacted: false },
    );
    const c1Left = c1Plan.projectedStates[0]?.left;
    expect(c1Left?.programme).toBeUndefined();
    expect(c1Left?.quantum).toBeUndefined();
    expect(c1Left?.delay).toBeUndefined();
    expect(c1Left?.values).toEqual([]);
    expect(c1Left?.documentRefIds).toEqual([]);
    expect(c1Left?.contractualBasis).toEqual([]);
    expect(c1Left !== undefined && "scenario" in c1Left).toBe(false);
  });

  it("filters requested context to the check profile's allowed vocabulary", () => {
    const resolutions = [
      deterministicResolution({
        checkId: "C1",
        unresolved: [{ question: "E-DEFINITION-INCOMPATIBLE", reason: "needs model" }],
      }),
    ];
    const candidates = [consistencyCandidate({ checkId: "C1" })];
    const claims = [normalisedClaim({ id: "claim-1" }), normalisedClaim({ id: "claim-2" })];

    const plan = compileDecisionPlanWithCandidates(resolutions, candidates, claims, {
      revision: "doc-1",
      maxQuestions: 60,
      maxExpansions: 20,
      allowUnredacted: false,
    });
    const question = plan.questions.find((q) => q.id.endsWith("E-DEFINITION-INCOMPATIBLE"));
    expect(question?.requestedContext).toEqual(["CTX-TERM-DEFINITION"]);
    expect(question?.requestedContext).not.toContain("CTX-REFERENCE-CONTENT");
    expect(
      allowedContextRequestsForQuestion("E-DEFINITION-INCOMPATIBLE", ["CTX-REFERENCE-CONTENT"]),
    ).toEqual([]);
  });

  it("projects document references when the profile needs them", () => {
    const claims = [
      normalisedClaim({ id: "claim-1", documentRefIds: ["doc-contract"] }),
      normalisedClaim({ id: "claim-2", documentRefIds: ["doc-contract"] }),
    ];
    const plan = compileDecisionPlanWithCandidates(
      [
        deterministicResolution({
          checkId: "C8",
          unresolved: [{ question: "E-REFERENCE-SUPPORTS-CLAIM", reason: "needs model" }],
        }),
      ],
      [consistencyCandidate({ checkId: "C8" })],
      claims,
      { revision: "doc-1", maxQuestions: 60, maxExpansions: 20, allowUnredacted: false },
    );
    expect(plan.projectedStates[0]?.left.documentRefIds).toEqual(["doc-contract"]);
  });

  it("projects the resolved pair for a multi-claim candidate", () => {
    const claims = [
      normalisedClaim({ id: "claim-1" }),
      normalisedClaim({ id: "claim-2" }),
      normalisedClaim({ id: "claim-3" }),
    ];
    const plan = compileDecisionPlanWithCandidates(
      [
        deterministicResolution({
          candidateId: "cand-1",
          pairClaimIds: ["claim-2", "claim-3"],
          unresolved: [{ question: "E-VALUE-INCOMPATIBLE", reason: "needs model" }],
        }),
      ],
      [consistencyCandidate({ claimIds: ["claim-1", "claim-2", "claim-3"] })],
      claims,
      { revision: "doc-1", maxQuestions: 60, maxExpansions: 20, allowUnredacted: false },
    );
    expect(plan.projectedStates[0]?.left.claimId).toBe("claim-2");
    expect(plan.projectedStates[0]?.right.claimId).toBe("claim-3");
  });

  it("projects section and promise evidence for C9", () => {
    const claims = [
      normalisedClaim({
        id: "claim-1",
        evidence: {
          documentId: "doc-1",
          sectionId: "section-3",
          sectionPath: ["Section 3", "Promises"],
          paragraphId: "p-3-0",
          startOffset: 0,
          endOffset: 10,
          exactText: "heading text",
          evidenceHash: "hash",
        },
      }),
      normalisedClaim({ id: "claim-2" }),
    ];
    const plan = compileDecisionPlanWithCandidates(
      [
        deterministicResolution({
          checkId: "C9",
          unresolved: [{ question: "E-SECTION-FULFILS-PROMISE", reason: "needs model" }],
        }),
      ],
      [consistencyCandidate({ checkId: "C9" })],
      claims,
      { revision: "doc-1", maxQuestions: 60, maxExpansions: 20, allowUnredacted: false },
    );
    expect(plan.projectedStates[0]?.left.evidence?.sectionId).toBe("section-3");
    expect(plan.projectedStates[0]?.left.evidence?.sectionPath).toEqual(["Section 3", "Promises"]);
  });
});
