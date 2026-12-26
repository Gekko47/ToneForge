import { describe, expect, it } from "vitest";
import { SystemOneCompiler } from "@/analysis/consistency/decision/systemOne/SystemOneCompiler";
import type { DecisionPlan } from "@/analysis/consistency/contracts";
import type { ProjectedClaimState } from "@/analysis/consistency/contracts/plan";

function projectedClaim(overrides: Partial<ProjectedClaimState> = {}): ProjectedClaimState {
  return {
    claimId: "claim-1",
    predicate: "the contractor reported a delay",
    subjectIds: [],
    eventIds: [],
    programmeIds: [],
    objectIds: [],
    workItemIds: [],
    documentRefIds: [],
    values: [],
    dates: [],
    scope: { kind: "unknown" },
    qualifiers: [],
    contractualBasis: [],
    evidenceBasis: [],
    ...overrides,
  };
}

describe("R5 decision: SystemOneCompiler", () => {
  const compiler = new SystemOneCompiler();

  function createPlan(overrides: Partial<DecisionPlan> = {}): DecisionPlan {
    return {
      revision: "doc-1",
      questions: [
        {
          kind: "binary",
          id: "E-VALUE-INCOMPATIBLE",
          prompt: "Are the values incompatible after unit conversion?",
          subjectId: "cand-1",
          requestedContext: [],
        },
        {
          kind: "choice",
          id: "E-DEFINITION-INCOMPATIBLE",
          prompt: "Are the term definitions incompatible?",
          subjectId: "cand-1",
          options: ["compatible", "incompatible", "unclear"],
          requestedContext: [],
        },
      ],
      projectedStates: [],
      budget: { maxQuestions: 60, maxExpansions: 20 },
      allowUnredacted: false,
      expandedContext: [],
      ...overrides,
    };
  }

  function compile(plan: DecisionPlan) {
    return compiler.compile(plan, { includeRawText: true });
  }

  it("requires an explicit literal true includeRawText gate", () => {
    const plan = createPlan();
    expect(() => compiler.compile(plan)).toThrow(/includeRawText: true/);
    expect(() => compiler.compile(plan, { includeRawText: false })).toThrow(/includeRawText: true/);
    expect(() => compiler.compile(plan, { includeRawText: "true" as unknown as boolean })).toThrow(
      /includeRawText: true/,
    );
    expect(() => compiler.compile(plan, { includeRawText: 1 as unknown as boolean })).toThrow(
      /includeRawText: true/,
    );
  });

  it("compiles a plan to a model request", () => {
    const plan = createPlan();
    const request = compile(plan);

    expect(request.systemPrompt).toBeTruthy();
    expect(request.prompt).toBeTruthy();
    expect(request.temperature).toBe(0.1);
    expect(request.maxTokens).toBe(4096);
  });

  it("asks for the answer values the mapper accepts", () => {
    const { systemPrompt } = compile(createPlan());
    expect(systemPrompt).toContain('binary: true, false or "unclear"');
    expect(systemPrompt).not.toMatch(/yes\/no/);
  });

  it("includes all questions in the prompt", () => {
    const plan = createPlan();
    const request = compile(plan);

    expect(request.prompt).toContain("E-VALUE-INCOMPATIBLE");
    expect(request.prompt).toContain("E-DEFINITION-INCOMPATIBLE");
    expect(request.prompt).toContain("Are the values incompatible");
    expect(request.prompt).toContain("Are the term definitions incompatible");
  });

  it("formats choice questions with options", () => {
    const plan = createPlan();
    const request = compile(plan);

    expect(request.prompt).toContain("compatible");
    expect(request.prompt).toContain("incompatible");
    expect(request.prompt).toContain("unclear");
  });

  it("handles empty questions array", () => {
    const plan = createPlan({ questions: [] });
    const request = compile(plan);

    expect(request.prompt).toBeTruthy();
    expect(request.systemPrompt).toBeTruthy();
  });

  it("respects budget in the prompt", () => {
    const plan = createPlan({ budget: { maxQuestions: 10, maxExpansions: 5 } });
    const request = compile(plan);

    expect(request.prompt).toContain("10");
    expect(request.prompt).toContain("5");
  });

  it("includes redaction flag in the prompt", () => {
    const plan = createPlan({ allowUnredacted: true });
    const request = compile(plan);

    expect(request.prompt).toContain("unredacted");
  });

  it("includes subjectId in the prompt", () => {
    const plan = createPlan();
    const request = compile(plan);

    expect(request.prompt).toContain("cand-1");
  });

  it("includes revision in the prompt", () => {
    const plan = createPlan({ revision: "doc-42" });
    const request = compile(plan);

    expect(request.prompt).toContain("doc-42");
  });

  it("includes question kind in the prompt", () => {
    const plan = createPlan();
    const request = compile(plan);

    expect(request.prompt).toContain("binary");
    expect(request.prompt).toContain("choice");
  });

  it("redacts expanded-context content when unredacted is not allowed", () => {
    const plan = createPlan({
      allowUnredacted: false,
      expandedContext: [
        {
          candidateId: "cand-1",
          kind: "CTX-RELATED-CLAIMS",
          content: "Contact the author at author@example.com for the basis.",
        },
      ],
    });
    const request = compile(plan);

    expect(request.prompt).toContain("[REDACTED_EMAIL]");
    expect(request.prompt).not.toContain("author@example.com");
  });

  it("keeps expanded-context content exact when unredacted is allowed", () => {
    const plan = createPlan({
      allowUnredacted: true,
      expandedContext: [
        {
          candidateId: "cand-1",
          kind: "CTX-RELATED-CLAIMS",
          content: "Contact the author at author@example.com for the basis.",
        },
      ],
    });
    const request = compile(plan);

    expect(request.prompt).toContain("author@example.com");
  });

  it("serializes the complete C-relevant projected state and diff contents", () => {
    const plan = createPlan({
      allowUnredacted: true,
      questions: [
        {
          kind: "binary",
          id: "cand-1:E-VALUE-INCOMPATIBLE",
          prompt: "Are the values incompatible after unit conversion?",
          subjectId: "cand-1",
          requestedContext: [],
        },
      ],
      projectedStates: [
        {
          candidateId: "cand-1",
          checkId: "C2",
          left: projectedClaim({
            claimId: "claim-1",
            subjectIds: ["entity-works"],
            eventIds: ["event-completion"],
            programmeIds: ["prog-1"],
            documentRefIds: ["doc-contract"],
            programme: {
              type: "accepted_baseline",
              identifier: "P-001",
              revision: "Rev C",
              statusDate: { iso: "2026-04-01", raw: "1 April 2026", coarse: false },
              dataDate: { iso: "2026-05-01", raw: "1 May 2026", coarse: false },
            },
            values: [{ raw: "1,250,000 USD", normalized: 1250000, currency: "USD" }],
            dates: [
              {
                role: "valuationPeriod",
                date: { iso: "2026-01-01", raw: "1 January 2026", coarse: false },
              },
            ],
            scope: { kind: "universal", description: "all work" },
            scenario: {
              type: "alternative",
              description: "the employer case",
              owner: { id: "party-employer", name: "The Employer" },
            },
            attribution: "party-contractor | attributedTo:party-employer",
            qualifiers: ["approximately", "subject to"],
            contractualBasis: [{ reference: "clause 12.3", clause: "12.3" }],
            evidence: {
              exactText: "the quantum is 1,250,000 USD nominal",
              paragraphId: "p-1-0",
              sectionPath: ["Quantum", "Valuation"],
            },
            evidenceBasis: [{ anchorId: "ev-1", role: "primary" }],
            delay: {
              analysisMethod: "time-impact",
              criticality: "critical",
              concurrency: "none",
              analysisWindow: {
                start: { iso: "2026-01-01", raw: "1 January 2026", coarse: false },
                end: { iso: "2026-03-01", raw: "1 March 2026", coarse: false },
              },
            },
            quantum: {
              amount: 1250000,
              currency: "USD",
              valuationPeriod: {
                start: { iso: "2026-01-01", raw: "1 January 2026", coarse: false },
                end: { iso: "2026-03-31", raw: "31 March 2026", coarse: false },
              },
              gross: 1250000,
              net: 1000000,
              tax: 250000,
            },
          }),
          right: projectedClaim({
            claimId: "claim-2",
            predicate: "the quantum is 1,000,000 USD",
            values: [{ raw: "1,000,000 USD", normalized: 1000000, currency: "USD" }],
          }),
          diff: {
            matches: [{ field: "entity", value: "entity-works" }],
            differences: [{ field: "value", left: "1250000", right: "1000000" }],
            unknowns: [{ field: "basis", reason: "one claim lacks basis" }],
          },
          deterministicAnswers: [
            {
              question: "E-EVENT-SAME",
              holds: true,
              reason: "shared event IDs: event-completion",
            },
          ],
          unresolvedQuestions: [
            { question: "E-VALUE-INCOMPATIBLE", reason: "needs model judgement" },
          ],
        },
      ],
    });

    const request = compile(plan);
    const prompt = request.prompt;

    expect(prompt).toContain("Programme: type=accepted_baseline");
    expect(prompt).toContain("identifier=P-001");
    expect(prompt).toContain("revision=Rev C");
    expect(prompt).toContain("dataDate=2026-05-01");
    expect(prompt).toContain("currency=USD");
    expect(prompt).toContain("Values: raw=1,250,000 USD normalized=1250000 currency=USD");
    expect(prompt).toContain("Dates: valuationPeriod=2026-01-01");
    expect(prompt).toContain("Scope: kind=universal description=all work");
    expect(prompt).toContain("Scenario: type=alternative");
    expect(prompt).toContain("owner=The Employer (party-employer)");
    expect(prompt).toContain("Attribution: party-contractor | attributedTo:party-employer");
    expect(prompt).toContain("Qualifiers: approximately; subject to");
    expect(prompt).toContain("Contractual basis: reference=clause 12.3 clause=12.3");
    expect(prompt).toContain("Document refs: doc-contract");
    expect(prompt).toContain("sectionPath=Quantum > Valuation");
    expect(prompt).toContain("Evidence basis: ev-1:primary");
    expect(prompt).toContain("analysisMethod=time-impact");
    expect(prompt).toContain("criticality=critical");
    expect(prompt).toContain("concurrency=none");
    expect(prompt).toContain("analysisWindow=2026-01-01 to 2026-03-01");
    expect(prompt).toContain("valuationPeriod=2026-01-01 to 2026-03-31");
    expect(prompt).toContain("gross=1250000");
    expect(prompt).toContain("net=1000000");
    expect(prompt).toContain("tax=250000");
    expect(prompt).toContain("E-EVENT-SAME=true (shared event IDs: event-completion)");
    expect(prompt).toContain("Diff differences:");
    expect(prompt).toContain("value: 1250000 vs 1000000");
    expect(prompt).toContain("Diff unknowns:");
    expect(prompt).toContain("basis: one claim lacks basis");
    expect(prompt).toContain("E-VALUE-INCOMPATIBLE: needs model judgement");
  });

  it("does not serialize fields the check profile did not project", () => {
    const plan = createPlan({
      allowUnredacted: true,
      questions: [
        {
          kind: "choice",
          id: "cand-1:E-DEFINITION-INCOMPATIBLE",
          prompt: "Are the term definitions incompatible?",
          subjectId: "cand-1",
          options: ["compatible", "incompatible", "unclear"],
          requestedContext: [],
        },
      ],
      projectedStates: [
        {
          candidateId: "cand-1",
          checkId: "C1",
          left: projectedClaim({ claimId: "claim-1" }),
          right: projectedClaim({ claimId: "claim-2" }),
          diff: { matches: [], differences: [], unknowns: [] },
          deterministicAnswers: [],
          unresolvedQuestions: [{ question: "E-DEFINITION-INCOMPATIBLE", reason: "needs model" }],
        },
      ],
    });

    const prompt = compile(plan).prompt;
    expect(prompt).toContain("Check: C1");
    expect(prompt).not.toContain("Programme:");
    expect(prompt).not.toContain("Quantum:");
    expect(prompt).not.toContain("Delay:");
    expect(prompt).not.toContain("Document refs:");
  });
});
