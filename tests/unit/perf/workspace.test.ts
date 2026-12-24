/** Workspace budgets (v2 §5.3): cards, queue and local re-check. */
import { describe, expect, it } from "vitest";
import { ConsistencyReportSchema, groupConsistencyIssues } from "../../../src/analysis/consistency";
import { recheckLocal } from "../../../src/analysis/consistency/recheck/localRecheck";
import { buildSubstanceItems } from "../../../src/taskpane/workspace/presenters/substanceItems";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import { expectWithinBudget, measureMedian } from "../../helpers/perfBudget";
import { sampleReviewItem } from "../../fixtures/reviewItems";
import { buildSyntheticDocument } from "../../helpers/syntheticDocument";

const issues = ConsistencyReportSchema.shape.issues.parse(
  Array.from({ length: 500 }, (_, index) => ({
    checkId: "C1",
    fingerprint: `fp-${index}`,
    title: `Completion date ${index} differs`,
    detail: "One section says March and another says April.",
    severity: "warning",
    confidence: 0.8,
    actionable: true,
    nodeIds: [`a-${index}`, `b-${index}`],
    evidence: {
      left: `Stage ${index} completes in March.`,
      right: `Stage ${index} completes in April.`,
      sectionLeft: "Section 1",
      sectionRight: "Section 4",
    },
    reason: "The dates disagree.",
  })),
);

function record(stage: string, median: number, budget: number): void {
  console.warn(`[workspace-perf] ${stage}: median of 5 ${median.toFixed(1)} ms`);
  if (process.env.npm_lifecycle_event !== "test:coverage") {
    expectWithinBudget(median, budget, 2, stage);
  }
}

describe("workspace budgets", () => {
  it("builds 500 cards within 50 ms", async () => {
    const groups = groupConsistencyIssues(issues);
    expect(buildSubstanceItems(groups).items).toHaveLength(500);

    record("500 cards", await measureMedian(() => void buildSubstanceItems(groups)), 50);
  });

  it("filters and steps a 500-item queue within 16 ms", async () => {
    const store = createWorkspaceStore();
    store.setItems(
      "tone",
      Array.from({ length: 500 }, (_, index) => sampleReviewItem({ key: `item-${index}` })),
    );

    const median = await measureMedian(() => {
      store.filterItems({ status: "open" });
      store.nextOpen("item-250");
      store.counts();
    });

    record("queue of 500", median, 16);
    store.dispose();
  });

  it("re-checks one value pair in 50,000 words within 300 ms", async () => {
    const text = `${buildSyntheticDocument({ words: 50_000, seed: 1 }).analysisText}\n\n${issues[0]!.evidence.left}`;

    record("local re-check", await measureMedian(() => void recheckLocal(issues[0]!, text)), 300);
  });
});
