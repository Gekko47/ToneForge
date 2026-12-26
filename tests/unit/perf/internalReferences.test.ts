import { describe, expect, it } from "vitest";
import { findAutomaticNumberingIssues } from "../../../src/rules/integrity/automaticNumbering";
import { scanInternalReferences } from "../../../src/rules/integrity/internalReferences";
import { expectWithinBudget, measureMedian, perfGuardsSkipped } from "../../helpers/perfBudget";
import { buildSyntheticDocument } from "../../helpers/syntheticDocument";

/**
 * Batch 31 internal reference integrity budget: one scan of the synthetic
 * 50,000-word fixture ≤ 50 ms median of 5 (with the shared ×2 tolerance).
 * Engineering ceiling, not a release claim.
 */
describe("internal reference performance on 50,000 words", () => {
  const synthetic = buildSyntheticDocument({ words: 50_000, seed: 1 });

  it("scans the 50,000-word fixture within 50 ms", async () => {
    if (perfGuardsSkipped()) {
      console.warn(
        "[internal-references-perf] skipped (TF_PERF=skip): no measurement was recorded",
      );
      return;
    }
    const result = scanInternalReferences(synthetic.nodes);
    expect(result.coverage.supportedNodes).toBeGreaterThan(0);

    const medianMs = await measureMedian(() => {
      scanInternalReferences(synthetic.nodes);
    });
    console.warn(
      `[internal-references-perf] scan median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`,
    );
    expectWithinBudget(medianMs, 50, 2, "internal references");
  }, 60_000);
});

describe("automatic numbering performance on 50,000 words (EN-7)", () => {
  it("checks a report in which every paragraph is numbered within 50 ms", async () => {
    if (perfGuardsSkipped()) return;
    const nodes = buildSyntheticDocument({ words: 50_000, seed: 1 }).nodes.map((node, index) => ({
      ...node,
      numbering: {
        label: `${Math.floor(index / 40) + 1}.${(index % 40) + 1}`,
        level: 1,
        listId: 1,
      },
    }));
    const medianMs = await measureMedian(() => {
      findAutomaticNumberingIssues(nodes);
    });
    console.warn(`[automatic-numbering-perf] median of 5: ${medianMs.toFixed(1)} ms`);
    expectWithinBudget(medianMs, 50, 2, "automatic numbering");
  }, 60_000);
});
