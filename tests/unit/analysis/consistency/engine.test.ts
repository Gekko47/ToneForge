import { describe, expect, it } from "vitest";
import type { LlmProvider, LlmResponse } from "../../../../src/ai/providers/LlmProvider";
import { MockAdapter } from "../../../../src/ai/providers/mockAdapter";
import {
  ConsistencyRunCancelled,
  outcomeForGateOverride,
  previewStatements,
  runConsistencyReview,
  segmentDocument,
} from "../../../../src/analysis/consistency/indexedEngine";
import { runPostModelGates } from "../../../../src/analysis/consistency/comparison/hardGates";
import {
  ConsistencySessionStore,
  MemoryStore,
  generateDataKey,
} from "../../../../src/analysis/consistency/persistence/index";

/**
 * R0 skeleton tests: the engine gate (consent first), the guards
 * (cancellation, staleness), and the honest empty report.
 */
function request(overrides: Record<string, unknown> = {}) {
  return {
    consistencyConsent: true,
    document: { revision: "r1", text: "First sentence. Second sentence.", sections: [] },
    ...overrides,
  };
}

describe("indexed engine skeleton", () => {
  it("splits text into trimmed non-empty statements", () => {
    expect(previewStatements("  First.  \n\nSecond!  ")).toEqual(["First.", "Second!"]);
    expect(previewStatements("")).toEqual([]);
  });

  it("segments with stable session ids and reads section identity from headings", () => {
    const statements = segmentDocument("## Intro\n\nAlpha. Beta.");
    expect(statements.map((statement) => statement.id)).toEqual(["s-0", "s-1"]);
    expect(statements.map((statement) => statement.section)).toEqual(["Intro", "Intro"]);
    expect(statements[0]?.index).toBe(0);
  });

  it("attributes statements to multiple markdown sections", () => {
    const statements = segmentDocument("Opening.\n\n## One\n\nAlpha. Beta.\n\n## Two\n\nGamma.");
    expect(statements.map((statement) => statement.text)).toEqual([
      "Opening.",
      "Alpha.",
      "Beta.",
      "Gamma.",
    ]);
    expect(statements.map((statement) => statement.section)).toEqual(["", "One", "One", "Two"]);
  });

  it("refuses without consent", async () => {
    await expect(
      runConsistencyReview({ document: { revision: "r1", text: "Hi.", sections: [] } }),
    ).rejects.toThrow();
  });

  it("returns an honest empty report tied to its revision", async () => {
    const report = await runConsistencyReview(request());
    expect(report.revision).toBe("r1");
    expect(report.issues).toEqual([]);
    expect(report.usedModel).toBe(false);
    expect(report.coverage.complete).toBe(false);
    expect(report.coverage.statementsTotal).toBe(2);
    expect(report.coverage.limitations.length).toBeGreaterThan(0);
  });

  it("reports progress through segmenting to done", async () => {
    const phases: string[] = [];
    await runConsistencyReview(request(), {
      onProgress: (progress) => phases.push(progress.phase),
    });
    expect(phases).toContain("segmenting");
    expect(phases[phases.length - 1]).toBe("done");
  });

  it("throws cancelled when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(runConsistencyReview(request(), { signal: controller.signal })).rejects.toThrow(
      ConsistencyRunCancelled,
    );
  });

  it("throws stale when the document moved underneath the run", async () => {
    await expect(
      runConsistencyReview(request(), { currentRevision: async () => "r2" }),
    ).rejects.toThrow(ConsistencyRunCancelled);
  });

  it("marks the cancellation reason", () => {
    expect(new ConsistencyRunCancelled("cancelled").reason).toBe("cancelled");
    expect(new ConsistencyRunCancelled("stale").reason).toBe("stale");
  });
});

/**
 * R2 extraction wiring: with a provider configured and
 * the run opted out of redaction, the document is
 * batched by its section hierarchy, claims are
 * extracted in two passes, and every claim's evidence
 * is proven against the document. Without the opt-out,
 * or without a provider, the run says so and compares
 * nothing.
 */
function headedRequest(overrides: Record<string, unknown> = {}) {
  return {
    consistencyConsent: true,
    document: {
      revision: "doc-r2",
      text: "## Programme\n\nThe contractor reported a six-week delay.\n\n## Quantum\n\nThe quantum is 1,250,000 USD.",
      sections: ["Programme", "Quantum"],
    },
    allowUnredacted: true,
    ...overrides,
  };
}

function rawClaim(overrides: Record<string, unknown> = {}) {
  // The extraction pipeline expects RawEvidence (paragraphId + exactText)
  // The locateEvidence function will resolve this to a full EvidenceAnchor
  // Document text: "## Programme\n\nThe contractor reported a six-week delay.\n\n## Quantum\n\nThe quantum is 1,250,000 USD."
  // "a six-week delay" starts at offset 38, ends at 54
  // FNV-1a hash of "a six-week delay" = 533f0dc0
  return {
    claimClass: "FACT_ASSERTION",
    predicate: "the contractor reported a delay",
    speaker: { id: "party-contractor", name: "The Contractor" },
    adoptionStatus: "reported_party_position",
    polarity: "positive",
    evidence: {
      paragraphId: "p-1-0",
      startOffset: 38,
      endOffset: 54,
      exactText: "a six-week delay",
      evidenceHash: "533f0dc0",
    },
    ...overrides,
  };
}

describe("R2 extraction wiring", () => {
  it("extracts and validates claims when a provider runs with the redaction opt-out", async () => {
    const provider = new MockAdapter({
      responses: {
        "six-week": JSON.stringify({ claims: [rawClaim()] }),
        "1,250,000": JSON.stringify({ claims: [] }),
      },
    });
    const report = await runConsistencyReview(headedRequest(), {
      provider,
    });
    expect(report.usedModel).toBe(true);
    expect(report.coverage.quarantinedClaims).toBe(0);
    // Regression: the informational summary is a note, not a limitation.
    // Nothing was skipped and nothing was left unreviewed, so the run is
    // complete — the note must not force `complete` false.
    expect(report.coverage.complete).toBe(true);
    expect(report.coverage.limitations).toHaveLength(0);
  });

  it("counts a claim whose quoted evidence is not in the document", async () => {
    const singleSection = {
      consistencyConsent: true,
      document: {
        revision: "doc-r2",
        text: "## Programme\n\nThe contractor reported a six-week delay.",
        sections: ["Programme"],
      },
      allowUnredacted: true,
    };
    const provider = new MockAdapter({
      responses: {
        "six-week": JSON.stringify({
          claims: [
            rawClaim({
              evidence: {
                paragraphId: "p-1-0",
                exactText: "a twelve-week delay",
              },
            }),
          ],
        }),
      },
    });
    const report = await runConsistencyReview(singleSection, {
      provider,
    });
    expect(report.usedModel).toBe(true);
    expect(report.coverage.quarantinedClaims).toBe(1);
  });

  it("skips extraction and makes no provider call when redaction is not opted out", async () => {
    let calls = 0;
    const provider: LlmProvider = {
      name: "counting",
      complete: async (): Promise<LlmResponse> => {
        calls += 1;
        return { text: "{}", model: "counting" };
      },
    };
    const report = await runConsistencyReview(headedRequest({ allowUnredacted: false }), {
      provider,
    });
    expect(calls).toBe(0);
    expect(report.usedModel).toBe(false);
    expect(report.coverage.quarantinedClaims).toBe(0);
    expect(report.coverage.limitations.join(" ")).toContain("no class-level redaction");
    expect(report.coverage.limitations.join(" ")).toContain("nothing was compared");
  });

  it("skips extraction when no provider is configured", async () => {
    const report = await runConsistencyReview(headedRequest());
    expect(report.usedModel).toBe(false);
    expect(report.coverage.limitations.join(" ")).toContain("No provider was configured");
  });

  it("reports the extracting phase when a provider runs", async () => {
    const phases: string[] = [];
    const provider = new MockAdapter({
      responses: {
        "six-week": JSON.stringify({ claims: [rawClaim()] }),
        "1,250,000": JSON.stringify({ claims: [] }),
      },
    });
    await runConsistencyReview(headedRequest(), {
      provider,
      onProgress: (progress) => phases.push(progress.phase),
    });
    expect(phases).toContain("extracting");
    expect(phases[phases.length - 1]).toBe("done");
  });

  it("maps a cancellation during extraction to ConsistencyRunCancelled", async () => {
    const controller = new AbortController();
    const provider: LlmProvider = {
      name: "aborting",
      complete: async (): Promise<LlmResponse> => {
        controller.abort();
        return { text: "{}", model: "aborting" };
      },
    };
    await expect(
      runConsistencyReview(headedRequest(), {
        provider,
        signal: controller.signal,
      }),
    ).rejects.toThrow(ConsistencyRunCancelled);
  });
});

/**
 * R3 retrieval wiring: after extraction, the accepted
 * claims are normalised, the nine indices are built,
 * and each check retrieves its plausible subjects. The
 * per-subject cap is applied and counted, so a capped
 * run says how much it did not read.
 */
function entityClaim(overrides: Record<string, unknown> = {}) {
  return {
    ...rawClaim(),
    subjectIds: ["entity-works"],
    predicate: "the works were delayed",
    ...overrides,
  };
}

function twoEntityClaimsResponse(): string {
  return JSON.stringify({
    claims: [entityClaim(), entityClaim({ predicate: "the works suffered disruption" })],
  });
}

describe("R3 retrieval wiring", () => {
  it("reports the normalising, indexing, and comparing phases", async () => {
    const phases: string[] = [];
    const provider = new MockAdapter({
      responses: {
        "six-week": JSON.stringify({ claims: [rawClaim()] }),
        "1,250,000": JSON.stringify({ claims: [] }),
      },
    });
    await runConsistencyReview(headedRequest(), {
      provider,
      onProgress: (progress) => phases.push(progress.phase),
    });
    expect(phases).toContain("normalising");
    expect(phases).toContain("indexing");
    expect(phases).toContain("comparing");
    expect(phases[phases.length - 1]).toBe("done");
  });

  it("counts the candidates each check retrieved", async () => {
    const provider = new MockAdapter({
      responses: {
        "six-week": twoEntityClaimsResponse(),
        "1,250,000": JSON.stringify({ claims: [] }),
      },
    });
    const report = await runConsistencyReview(headedRequest(), {
      provider,
    });
    // Two claims about one entity, in two ways: C1 retrieves
    // them as one terminology subject.
    expect(report.coverage.perCheck.C1).toBe(1);
    expect(report.coverage.comparisonsMade).toBeGreaterThan(0);
  });

  it("reports the claims a capped subject did not contribute", async () => {
    const provider = new MockAdapter({
      responses: {
        "six-week": twoEntityClaimsResponse(),
        "1,250,000": JSON.stringify({ claims: [] }),
      },
    });
    const report = await runConsistencyReview(headedRequest({ maxPerSubject: 1 }), { provider });
    expect(report.coverage.blockOverflowSkipped).toBeGreaterThan(0);
    expect(report.coverage.complete).toBe(false);
    expect(report.coverage.limitations.join(" ")).toContain("per-subject cap");
  });

  it("keeps a model refusal unresolved rather than deriving consistent", async () => {
    const provider = new MockAdapter({
      responses: {
        "six-week": twoEntityClaimsResponse(),
        "1,250,000": JSON.stringify({ claims: [] }),
      },
    });
    const decisionProvider = new MockAdapter({ defaultResponse: "not json" });
    const report = await runConsistencyReview(headedRequest(), { provider, decisionProvider });
    expect(report.coverage.unresolved).toBeGreaterThan(0);
    expect(report.coverage.decisionParseFailed).toBe(true);
    expect(report.coverage.limitations.join(" ")).toContain("could not be parsed");
    expect(report.issues.some((issue) => issue.checkId === "C1")).toBe(false);
  });

  it("counts valid but unanswered model output as unresolved, not adjudicated", async () => {
    const provider = new MockAdapter({
      responses: {
        "six-week": twoEntityClaimsResponse(),
        "1,250,000": JSON.stringify({ claims: [] }),
      },
    });
    const decisionProvider = new MockAdapter({ defaultResponse: "[]" });
    const report = await runConsistencyReview(headedRequest(), { provider, decisionProvider });
    expect(report.coverage.decisionParseFailed).toBe(false);
    expect(report.coverage.unresolved).toBeGreaterThan(0);
    expect(report.coverage.decisionAdjudicated).toBe(0);
    expect(report.coverage.modelAdjudicated).toBe(0);
    expect(report.coverage.limitations.join(" ")).toContain("remained unresolved");
  });

  it("counts quarantined claims in coverage limitations", async () => {
    const singleSection = {
      consistencyConsent: true,
      document: {
        revision: "doc-r2",
        text: "## Programme\n\nThe contractor reported a six-week delay.",
        sections: ["Programme"],
      },
      allowUnredacted: true,
    };
    const provider = new MockAdapter({
      responses: {
        "six-week": JSON.stringify({
          claims: [
            rawClaim({
              evidence: { paragraphId: "p-1-0", exactText: "a twelve-week delay" },
            }),
          ],
        }),
      },
    });
    const report = await runConsistencyReview(singleSection, { provider });
    expect(report.coverage.quarantinedClaims).toBe(1);
    expect(report.coverage.limitations.join(" ")).toContain("quarantined");
  });
});

describe("R4 multi-claim driving pair", () => {
  it("reports the driving pair's conflict and issue evidence when the first two claims gate out", async () => {
    const document = {
      revision: "doc-s11b-f04",
      text: "## Quantum\n\nThe delay was ten days.\n\nThe delay was ten days again.\n\nThe delay was twenty days.",
      sections: ["Quantum"],
    };
    const baseClaim = {
      claimClass: "FACT_ASSERTION",
      predicate: "the delay duration",
      adoptionStatus: "author_opinion",
      polarity: "positive",
      subjectIds: ["entity-works"],
      scenario: { type: "primary" },
      scope: { kind: "universal" },
    };
    const rawClaims = [
      {
        ...baseClaim,
        speaker: { id: "party-contractor", name: "The Contractor" },
        values: [{ raw: "10 days" }],
        evidence: { paragraphId: "p-1-0", exactText: "ten days" },
      },
      {
        ...baseClaim,
        speaker: { id: "party-employer", name: "The Employer" },
        values: [{ raw: "10 days" }],
        evidence: { paragraphId: "p-1-1", exactText: "ten days again" },
      },
      {
        ...baseClaim,
        speaker: { id: "party-employer", name: "The Employer" },
        values: [{ raw: "20 days" }],
        evidence: { paragraphId: "p-1-2", exactText: "twenty days" },
      },
    ];
    const provider = new MockAdapter({
      responses: { Quantum: JSON.stringify({ claims: rawClaims }) },
    });
    const report = await runConsistencyReview(
      {
        consistencyConsent: true,
        document,
        checks: ["C2"],
        allowUnredacted: true,
      },
      { provider },
    );

    expect(report.coverage.gated).toBe(0);
    const issue = report.issues.find((candidate) => candidate.checkId === "C2");
    expect(issue).toBeDefined();
    if (issue === undefined) return;
    expect(issue.nodeIds).toEqual(["claim-2", "claim-3"]);
    expect(issue.evidence.left).toBe("ten days again");
    expect(issue.evidence.right).toBe("twenty days");
    const leftStart = document.text.indexOf("ten days again");
    const rightStart = document.text.indexOf("twenty days");
    expect(issue.ranges?.left).toEqual({
      start: leftStart,
      end: leftStart + "ten days again".length,
    });
    expect(issue.ranges?.right).toEqual({
      start: rightStart,
      end: rightStart + "twenty days".length,
    });
  });
});

describe("deterministic conflict resolution", () => {
  it("resolves a proven C2 conflict before the decision provider is consulted", async () => {
    const conflictDocument = {
      revision: "doc-s16-f12",
      text: "## Quantum\n\nThe delay was ten days.\n\nThe delay was twenty days.",
      sections: ["Quantum"],
    };
    const baseClaim = {
      claimClass: "FACT_ASSERTION",
      predicate: "the delay duration",
      adoptionStatus: "author_opinion",
      polarity: "positive",
      subjectIds: ["entity-works"],
      scenario: { type: "primary" },
      scope: { kind: "universal" },
    };
    const rawClaims = [
      {
        ...baseClaim,
        speaker: { id: "party-employer", name: "The Employer" },
        values: [{ raw: "10 days" }],
        evidence: { paragraphId: "p-1-0", exactText: "ten days" },
      },
      {
        ...baseClaim,
        speaker: { id: "party-employer", name: "The Employer" },
        values: [{ raw: "20 days" }],
        evidence: { paragraphId: "p-1-1", exactText: "twenty days" },
      },
    ];
    const provider = new MockAdapter({
      responses: { Quantum: JSON.stringify({ claims: rawClaims }) },
    });
    // A proven conflict resolves deterministically before the model, so the
    // decision provider is never consulted. The model-contradicts-proven
    // post-gate rejection is unreachable through runConsistencyReview: the
    // resolver returns answers and unresolved disjoint per question.
    const report = await runConsistencyReview(
      {
        consistencyConsent: true,
        document: conflictDocument,
        checks: ["C2"],
        allowUnredacted: true,
      },
      { provider, decisionProvider: scriptedDecision({}) },
    );

    expect(report.coverage.gated).toBe(0);
    expect(report.coverage.decisionAdjudicated).toBe(0);
    expect(report.coverage.modelAdjudicated).toBe(0);
    const issue = report.issues.find((candidate) => candidate.checkId === "C2");
    expect(issue).toBeDefined();
    if (issue === undefined) return;
    expect(issue.outcome).toBe("D-CONFLICT");
    expect(issue.reason).toBe(
      "substantive-conflict-proven, a substantive incompatibility was proven",
    );
  });
});

interface ScriptedQuestion {
  readonly id: string;
  readonly kind: string;
  readonly eQuestion: string;
}

function parseDecisionQuestions(prompt: string): ScriptedQuestion[] {
  return [...prompt.matchAll(/^Question (\S+) \((binary|choice|score)\):/gm)].map((match) => {
    const id = match[1] ?? "";
    const separator = id.indexOf(":");
    return {
      id,
      kind: match[2] ?? "binary",
      eQuestion: separator === -1 ? id : id.slice(separator + 1),
    };
  });
}

function scriptedDecision(
  answers: Readonly<Record<string, boolean | string>>,
  options: { defaultBinary?: boolean } = {},
): LlmProvider {
  const defaultBinary = options.defaultBinary ?? true;
  return {
    name: "scripted-decision",
    complete: async (request): Promise<LlmResponse> => {
      const payload: {
        questionId: string;
        answer: string | boolean;
        confidence: number;
        reasoning: string;
      }[] = parseDecisionQuestions(request.prompt).flatMap((question) => {
        const override = answers[question.eQuestion];
        if (override === "omit") return [];
        if (override !== undefined) {
          return [
            { questionId: question.id, answer: override, confidence: 0.95, reasoning: "scripted" },
          ];
        }
        if (question.kind === "binary") {
          return [
            {
              questionId: question.id,
              answer: defaultBinary,
              confidence: 0.95,
              reasoning: "scripted",
            },
          ];
        }
        return [];
      });
      return { text: JSON.stringify(payload), model: "scripted-decision" };
    },
  };
}

const MODEL_DOCUMENT = {
  revision: "model-doc",
  text: "## Quantum\n\nThe delay was ten days.\n\nThe delay was twenty kg.",
  sections: ["Quantum"],
};

function modelClaimsResponse(): string {
  const base = {
    claimClass: "FACT_ASSERTION",
    predicate: "the delay duration",
    adoptionStatus: "author_opinion",
    polarity: "positive",
    subjectIds: ["entity-works"],
    scope: { kind: "universal" },
    speaker: { id: "party-contractor", name: "The Contractor" },
  };
  return JSON.stringify({
    claims: [
      {
        ...base,
        values: [{ raw: "10 days" }],
        evidence: { paragraphId: "p-1-0", exactText: "ten days" },
      },
      {
        ...base,
        values: [{ raw: "20 kg" }],
        evidence: { paragraphId: "p-1-1", exactText: "twenty kg" },
      },
    ],
  });
}

async function runModelC2(decisionProvider: LlmProvider) {
  const provider = new MockAdapter({ responses: { Quantum: modelClaimsResponse() } });
  return runConsistencyReview(
    {
      consistencyConsent: true,
      document: MODEL_DOCUMENT,
      checks: ["C2"],
      allowUnredacted: true,
    },
    { provider, decisionProvider },
  );
}

describe("R5/R6 model adjudication and coverage accounting", () => {
  it("surfaces a model-proven conflict as D-CONFLICT", async () => {
    const report = await runModelC2(scriptedDecision({ "E-VALUE-INCOMPATIBLE": true }));
    const issue = report.issues.find((candidate) => candidate.checkId === "C2");
    expect(issue).toBeDefined();
    expect(issue?.outcome).toBe("D-CONFLICT");
    expect(report.coverage.decisionAdjudicated).toBe(1);
    expect(report.coverage.modelAdjudicated).toBe(1);
  });

  it("does not surface a model D-CONSISTENT outcome as an issue", async () => {
    const report = await runModelC2(scriptedDecision({ "E-VALUE-INCOMPATIBLE": false }));
    expect(report.issues).toEqual([]);
    expect(report.coverage.unresolved).toBe(0);
    expect(report.coverage.decisionAdjudicated).toBe(1);
  });

  it("does not surface a model D-DIFFERENT-* outcome as an issue", async () => {
    const report = await runModelC2(
      scriptedDecision({ "E-VALUE-INCOMPATIBLE": false, "E-SCENARIO-SAME": false }),
    );
    expect(report.issues).toEqual([]);
    expect(report.coverage.unresolved).toBe(0);
    expect(report.coverage.decisionAdjudicated).toBe(1);
  });

  it("maps a post-model gate override to the proven outcome", () => {
    const gate = runPostModelGates(
      [],
      "C2",
      [{ question: "E-VALUE-INCOMPATIBLE", holds: false, reason: "model says equal" }],
      [{ question: "E-VALUE-INCOMPATIBLE", holds: true, reason: "proven different" }],
    );
    expect(gate.accept).toBe(false);
    expect(gate.overrideState).toBe("conflict");
    expect(outcomeForGateOverride(gate.overrideState)).toBe("D-CONFLICT");
    expect(outcomeForGateOverride("consistent")).toBe("D-CONSISTENT");
    expect(outcomeForGateOverride("not_comparable")).toBe("D-NOT-COMPARABLE");
    expect(outcomeForGateOverride(null)).toBe("D-AMBIGUOUS");
  });

  it("counts budget-exceeded candidates and reports the limitation", async () => {
    const document = {
      revision: "budget-doc",
      text: "## Quantum\n\nAlpha ten days.\n\nAlpha twenty kg.\n\nBeta ten days.\n\nBeta twenty kg.",
      sections: ["Quantum"],
    };
    const base = {
      claimClass: "FACT_ASSERTION",
      adoptionStatus: "author_opinion",
      polarity: "positive",
      subjectIds: ["entity-works"],
      scope: { kind: "universal" },
      speaker: { id: "party-contractor", name: "The Contractor" },
    };
    const rawClaims = [
      {
        ...base,
        predicate: "alpha metric",
        values: [{ raw: "10 days" }],
        evidence: { paragraphId: "p-1-0", exactText: "ten days" },
      },
      {
        ...base,
        predicate: "alpha metric",
        values: [{ raw: "20 kg" }],
        evidence: { paragraphId: "p-1-1", exactText: "twenty kg" },
      },
      {
        ...base,
        predicate: "beta metric",
        values: [{ raw: "10 days" }],
        evidence: { paragraphId: "p-1-2", exactText: "ten days" },
      },
      {
        ...base,
        predicate: "beta metric",
        values: [{ raw: "20 kg" }],
        evidence: { paragraphId: "p-1-3", exactText: "twenty kg" },
      },
    ];
    const provider = new MockAdapter({
      responses: { Quantum: JSON.stringify({ claims: rawClaims }) },
    });
    const report = await runConsistencyReview(
      {
        consistencyConsent: true,
        document,
        checks: ["C2"],
        allowUnredacted: true,
        maxAdjudications: 1,
      },
      { provider, decisionProvider: scriptedDecision({ "E-VALUE-INCOMPATIBLE": false }) },
    );
    expect(report.coverage.budgetExceeded).toBe(1);
    expect(report.coverage.unresolved).toBeGreaterThanOrEqual(2);
    expect(report.coverage.complete).toBe(false);
    expect(report.coverage.limitations.join(" ")).toContain("adjudication budget");
    expect(report.coverage.limitations.join(" ")).toContain("remained unresolved");
  });

  it("counts a pre-model gated candidate", async () => {
    const document = {
      revision: "gated-doc",
      text: "## Quantum\n\nThe contractor gave ten days.\n\nThe employer gave twenty days.",
      sections: ["Quantum"],
    };
    const base = {
      claimClass: "FACT_ASSERTION",
      adoptionStatus: "author_opinion",
      polarity: "positive",
      subjectIds: ["entity-works"],
      scope: { kind: "universal" },
    };
    const rawClaims = [
      {
        ...base,
        predicate: "the delay was ten days",
        speaker: { id: "party-contractor", name: "The Contractor" },
        values: [{ raw: "10 days" }],
        evidence: { paragraphId: "p-1-0", exactText: "ten days" },
      },
      {
        ...base,
        predicate: "the delay was twenty days",
        speaker: { id: "party-employer", name: "The Employer" },
        values: [{ raw: "20 days" }],
        evidence: { paragraphId: "p-1-1", exactText: "twenty days" },
      },
    ];
    const provider = new MockAdapter({
      responses: { Quantum: JSON.stringify({ claims: rawClaims }) },
    });
    const report = await runConsistencyReview(
      {
        consistencyConsent: true,
        document,
        checks: ["C1"],
        allowUnredacted: true,
      },
      { provider },
    );
    expect(report.coverage.gated).toBe(1);
    expect(report.issues).toEqual([]);
  });

  it("records the review band without presenting an issue", async () => {
    const document = {
      revision: "review-band-doc",
      text: "## Quantum\n\nThe delay was ten days.\n\nThe delay was twenty days.",
      sections: ["Quantum"],
    };
    const base = {
      claimClass: "FACT_ASSERTION",
      adoptionStatus: "author_opinion",
      polarity: "positive",
      subjectIds: ["entity-works"],
      scope: { kind: "universal" },
      speaker: { id: "party-contractor", name: "The Contractor" },
    };
    const rawClaims = [
      {
        ...base,
        predicate: "the delay was ten days",
        values: [{ raw: "10 days" }],
        evidence: { paragraphId: "p-1-0", exactText: "ten days" },
      },
      {
        ...base,
        predicate: "the delay was twenty days",
        values: [{ raw: "20 days" }],
        evidence: { paragraphId: "p-1-1", exactText: "twenty days" },
      },
    ];
    const provider = new MockAdapter({
      responses: { Quantum: JSON.stringify({ claims: rawClaims }) },
    });
    const report = await runConsistencyReview(
      {
        consistencyConsent: true,
        document,
        checks: ["C1"],
        allowUnredacted: true,
      },
      { provider },
    );
    expect(report.issues).toEqual([]);
    expect(report.coverage.reviewBandSuppressed).toBe(1);
  });

  it("reruns unanswered questions once with bounded expanded context", async () => {
    let calls = 0;
    const decisionProvider: LlmProvider = {
      name: "expansion",
      complete: async (request): Promise<LlmResponse> => {
        calls += 1;
        const payload = parseDecisionQuestions(request.prompt).flatMap((question) => {
          if (question.eQuestion === "E-VALUE-INCOMPATIBLE") {
            return [{ questionId: question.id, answer: false, confidence: 0.95 }];
          }
          if (question.eQuestion === "E-TEMPORAL-COMPARABLE" && calls === 1) {
            return [];
          }
          if (question.kind === "binary") {
            return [{ questionId: question.id, answer: true, confidence: 0.95 }];
          }
          return [];
        });
        return { text: JSON.stringify(payload), model: "expansion" };
      },
    };
    const report = await runModelC2(decisionProvider);
    expect(calls).toBe(2);
    expect(report.coverage.unresolved).toBe(0);
    expect(report.issues).toEqual([]);
  });

  it("cancels during the decision stage", async () => {
    const controller = new AbortController();
    const provider = new MockAdapter({ responses: { Quantum: modelClaimsResponse() } });
    const decisionProvider: LlmProvider = {
      name: "aborting-decision",
      complete: async (): Promise<LlmResponse> => {
        controller.abort();
        return { text: "[]", model: "aborting-decision" };
      },
    };
    await expect(
      runConsistencyReview(
        {
          consistencyConsent: true,
          document: MODEL_DOCUMENT,
          checks: ["C2"],
          allowUnredacted: true,
        },
        { provider, decisionProvider, signal: controller.signal },
      ),
    ).rejects.toThrow(ConsistencyRunCancelled);
  });

  it("refuses a run superseded during the decision stage", async () => {
    let current = true;
    const provider = new MockAdapter({ responses: { Quantum: modelClaimsResponse() } });
    const decisionProvider: LlmProvider = {
      name: "superseded-decision",
      complete: async (): Promise<LlmResponse> => {
        current = false;
        return { text: "[]", model: "superseded-decision" };
      },
    };
    await expect(
      runConsistencyReview(
        {
          consistencyConsent: true,
          document: MODEL_DOCUMENT,
          checks: ["C2"],
          allowUnredacted: true,
        },
        { provider, decisionProvider, isCurrent: () => current },
      ),
    ).rejects.toThrow(ConsistencyRunCancelled);
  });

  it("refuses a superseded run before doing any work", async () => {
    await expect(runConsistencyReview(request(), { isCurrent: () => false })).rejects.toMatchObject(
      { reason: "stale" },
    );
  });
});

describe("R7 persistence provenance from the engine", () => {
  it("records the per-run redaction decision for opted-in and opted-out runs", async () => {
    const store = new ConsistencySessionStore(new MemoryStore(), await generateDataKey());
    for (const allowUnredacted of [true, false]) {
      const revision = `rev-${String(allowUnredacted)}`;
      const report = await runConsistencyReview(
        request({
          document: { revision, text: "Hello.", sections: [] },
          allowUnredacted,
        }),
        { store },
      );
      expect(report.revision).toBe(revision);
      const loaded = await store.load(revision);
      expect(loaded?.provenance.allowUnredacted).toBe(allowUnredacted);
    }
  });
});
