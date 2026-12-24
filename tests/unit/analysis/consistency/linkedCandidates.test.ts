import { describe, expect, it } from "vitest";
import { expectWithinBudget, measureMedian } from "../../../helpers/perfBudget";
import { MockAdapter } from "../../../../src/ai/providers/mockAdapter";
import { runConsistencyReview } from "../../../../src/analysis/consistency/indexedEngine";
import { conclusionFindingCandidates } from "../../../../src/analysis/consistency/candidates/linkedCandidates";
import type { RetrievalContext } from "../../../../src/analysis/consistency/candidates/kit";
import { statement, type ExpertStatement } from "../../../fixtures/consistencyExpert/kit";

const ANCHOR = {
  documentId: "d",
  paragraphId: "p",
  startOffset: 0,
  endOffset: 1,
  exactText: "x",
  textHash: "h",
};

interface Run {
  checks: readonly string[];
  statements: readonly ExpertStatement[];
  sectionPromise?: string;
}

/** Run with a model that records what it was asked and calls every pair a conflict. */
async function run({ checks, statements, sectionPromise }: Run) {
  const claims = statements.map((entry, index) => ({
    ...entry.claim,
    evidence: { paragraphId: `p-1-${index}`, exactText: entry.text },
  }));
  const prompts: string[] = [];
  const report = await runConsistencyReview(
    {
      consistencyConsent: true,
      allowUnredacted: true,
      checks,
      document: {
        revision: "x",
        text: `## Report\n\n${statements.map((entry) => entry.text).join("\n\n")}`,
        sections: ["Report"],
      },
    },
    {
      provider: new MockAdapter({
        responses: { Report: JSON.stringify({ claims, sectionPromise }) },
      }),
      decisionProvider: {
        name: "scripted",
        complete: async (request) => {
          prompts.push(request.prompt);
          const asked = [...request.prompt.matchAll(/^Question (\S+) \((binary|choice)\):/gm)];
          const answers = asked.map((match) => ({
            questionId: match[1],
            answer: match[2] === "choice" ? "contradicts" : true,
            confidence: 0.95,
            reasoning: "scripted",
          }));
          return { text: JSON.stringify(answers), model: "scripted" };
        },
      },
    },
  );
  return { report, prompts: prompts.join("\n") };
}

const assumption = statement("We assume the crane was available on all working days.", {
  claimClass: "ASSUMPTION",
  predicate: "crane availability assumed",
  ref: "a",
});
const conclusion = (links: boolean) =>
  statement("We conclude the delay was not caused by the crane.", {
    predicate: "crane did not cause delay",
    ...(links ? { links: [{ type: "assumes", target: "a" }] } : {}),
  });
const exception = statement("The crane was unavailable on two days in March.", {
  predicate: "crane unavailable on two days",
  scope: { kind: "exception" },
});

describe("link-aware candidates", () => {
  it("adds a dependent-assumption candidate only when the link is stated", async () => {
    const without = await run({
      checks: ["C10"],
      statements: [assumption, conclusion(false), exception],
    });
    const linked = await run({
      checks: ["C10"],
      statements: [assumption, conclusion(true), exception],
    });
    expect(linked.report.coverage.perCheck.C10).toBe(
      (without.report.coverage.perCheck.C10 ?? 0) + 1,
    );
  });

  it("asks nothing extra about an assumption whose neighbours are framed alike", async () => {
    const linked = await run({ checks: ["C10"], statements: [assumption, conclusion(true)] });
    expect(linked.report.coverage.perCheck.C10).toBe(0);
  });

  it("tells the decision model what the section promised", async () => {
    const statements = [
      statement("We were instructed to value the variations.", { predicate: "instruction" }),
      statement("The programme was reviewed.", { predicate: "programme review" }),
    ];
    const promised = await run({
      checks: ["C9"],
      statements,
      sectionPromise: "This section values each variation.",
    });
    expect(promised.prompts).toContain(
      "Section promises: Report: This section values each variation.",
    );

    const silent = await run({ checks: ["C9"], statements });
    expect(silent.prompts).toContain("Section promises: Report\n");
  });
});

describe("linked retrieval cost", () => {
  it("handles 2,000 claims and 1,000 links without scanning pairs", async () => {
    const claims = new Map(
      Array.from({ length: 2000 }, (_, index) => {
        const id = `claim-${index}`;
        const links =
          index % 2 === 0
            ? [{ type: "answers" as const, targetClaimId: `claim-${index + 1}` }]
            : undefined;
        const claim = { id, links, predicate: { text: id }, subjectIds: [], evidence: ANCHOR };
        return [id, { claim }];
      }),
    );
    const ctx = {
      maxPerSubject: 12,
      indices: {
        claims: { claimIds: [...claims.keys()], byId: (id: string) => claims.get(id) ?? null },
      },
    } as unknown as RetrievalContext;

    expect(conclusionFindingCandidates(ctx, 1)).toHaveLength(1000);
    const median = await measureMedian(() => {
      conclusionFindingCandidates(ctx, 1);
    });
    expectWithinBudget(median, 100, 2, "linked retrieval");
  });
});
