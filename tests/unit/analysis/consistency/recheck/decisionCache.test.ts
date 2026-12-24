import { describe, expect, it, vi } from "vitest";
import type { LlmProvider } from "../../../../../src/ai/providers/LlmProvider";
import { MockAdapter } from "../../../../../src/ai/providers/mockAdapter";
import { runConsistencyReview } from "../../../../../src/analysis/consistency/indexedEngine";
import { createDecisionCache } from "../../../../../src/analysis/consistency/recheck/decisionCache";
import type { ExpertCase } from "../../../../fixtures/consistencyExpert/kit";
import { X2 } from "../../../../fixtures/consistencyExpert/x2";
import { X3 } from "../../../../fixtures/consistencyExpert/x3";
import { X4 } from "../../../../fixtures/consistencyExpert/x4";
import { X6 } from "../../../../fixtures/consistencyExpert/x6";
import { X8 } from "../../../../fixtures/consistencyExpert/x8";

const CANDIDATES = [X2, X3, X4, X6, X8].flatMap((category) => category.cases);

function scripted() {
  const complete = vi.fn<LlmProvider["complete"]>(async (request) => {
    const answers = [...request.prompt.matchAll(/^Question (\S+) \((binary|choice)\):/gm)].map(
      (match) => ({
        questionId: match[1],
        answer: match[2] === "choice" ? "contradicts" : true,
        confidence: 0.95,
        reasoning: "scripted",
      }),
    );
    return { text: JSON.stringify(answers), model: "scripted" };
  });
  return { name: "scripted", complete };
}

async function review(
  item: ExpertCase,
  decisionProvider: LlmProvider,
  cache: ReturnType<typeof createDecisionCache>,
  extra = "",
) {
  const claims = item.statements.map((entry, index) => ({
    ...entry.claim,
    evidence: { paragraphId: `p-1-${index}`, exactText: entry.text },
  }));
  const text = `## Report\n\n${item.statements.map((entry) => entry.text).join("\n\n")}${extra}`;
  return runConsistencyReview(
    {
      consistencyConsent: true,
      allowUnredacted: true,
      document: { revision: `r${extra.length}`, text, sections: ["Report"] },
    },
    {
      provider: new MockAdapter({ responses: { Report: JSON.stringify({ claims }) } }),
      decisionProvider,
      decisionCache: cache,
    },
  );
}

async function firstAdjudicatedCase(): Promise<ExpertCase> {
  for (const item of CANDIDATES) {
    if (item.statements.length === 0) continue;
    const probe = scripted();
    await review(item, probe, createDecisionCache());
    if (probe.complete.mock.calls.length > 0) return item;
  }
  throw new Error("No fixture reaches the decision model");
}

describe("decision cache", () => {
  it("asks nothing again for statements an edit elsewhere did not touch", async () => {
    const item = await firstAdjudicatedCase();
    const provider = scripted();
    const cache = createDecisionCache();

    const first = await review(item, provider, cache);
    const asked = provider.complete.mock.calls.length;
    const second = await review(item, provider, cache, "\n\nAn unrelated closing remark.");

    expect(asked).toBeGreaterThan(0);
    expect(provider.complete.mock.calls.length).toBe(asked);
    expect(second.issues.map((issue) => issue.fingerprint)).toEqual(
      first.issues.map((issue) => issue.fingerprint),
    );
  });

  it("asks again after the cache is cleared", async () => {
    const item = await firstAdjudicatedCase();
    const provider = scripted();
    const cache = createDecisionCache();

    await review(item, provider, cache);
    const asked = provider.complete.mock.calls.length;
    cache.clear();
    await review(item, provider, cache);

    expect(provider.complete.mock.calls.length).toBe(asked * 2);
  });
});
