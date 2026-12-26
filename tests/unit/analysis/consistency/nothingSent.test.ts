import { describe, expect, it } from "vitest";
import type { LlmProvider, LlmResponse } from "../../../../src/ai/providers/LlmProvider";
import type { ConsistencyReport } from "../../../../src/analysis/consistency/contracts";
import { runConsistencyReview } from "../../../../src/analysis/consistency/indexedEngine";

const request = (overrides: Record<string, unknown> = {}) => ({
  consistencyConsent: true,
  document: { revision: "r", text: "## Delay\n\nThe delay was six weeks.", sections: ["Delay"] },
  allowUnredacted: true,
  ...overrides,
});
const codes = (report: ConsistencyReport) => report.coverage.limitations.map(({ code }) => code);

describe("a run that sends nothing", () => {
  it("skips extraction and makes no provider call when redaction is not opted out", async () => {
    let calls = 0;
    const provider: LlmProvider = {
      name: "counting",
      complete: async (): Promise<LlmResponse> => {
        calls += 1;
        return { text: "{}", model: "counting" };
      },
    };
    const report = await runConsistencyReview(request({ allowUnredacted: false }), {
      provider,
    });
    expect(calls).toBe(0);
    expect(report.usedModel).toBe(false);
    expect(report.coverage.quarantinedClaims).toBe(0);
    expect(codes(report)).toEqual(["sending_not_allowed"]);
  });

  it("skips extraction when no provider is configured", async () => {
    const report = await runConsistencyReview(request());
    expect(report.usedModel).toBe(false);
    expect(codes(report)).toEqual(["no_provider"]);
  });
});
