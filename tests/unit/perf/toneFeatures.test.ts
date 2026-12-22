import { describe, it } from "vitest";
import { computeFeatures } from "../../../src/analysis/tone/measure/features";
import { expectWithinBudget, measureMedian, perfGuardsSkipped } from "../../helpers/perfBudget";
import { buildSyntheticDocument } from "../../helpers/syntheticDocument";

/**
 * Batch 34 performance budget: measured tone features on the synthetic
 * 50,000-word fixture within 400 ms (shared ×2 tolerance). The synthetic
 * document is built once outside the measured loop; the guard is an engineering
 * ceiling, not a release claim.
 */
const synthetic = buildSyntheticDocument({ words: 50_000, seed: 1 });
const TEXT = synthetic.analysisText;

describe("measured tone features performance on 50,000 words", () => {
  it("computes all measured features within 400 ms", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[tone-features-perf] skipped (TF_PERF=skip): no measurement was recorded");
      return;
    }
    const medianMs = await measureMedian(() => {
      computeFeatures(TEXT, []);
    });
    console.warn(
      `[tone-features-perf] features median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`,
    );
    expectWithinBudget(medianMs, 400, 2, "tone measured features");
  });
});
