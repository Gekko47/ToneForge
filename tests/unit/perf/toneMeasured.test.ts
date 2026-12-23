import { describe, it } from "vitest";
import { computeFeatures } from "../../../src/analysis/tone/measure/features";
import { measuredDimensions } from "../../../src/analysis/tone/measure/measuredDimensions";
import { expectWithinBudget, measureMedian, perfGuardsSkipped } from "../../helpers/perfBudget";
import { buildSyntheticDocument } from "../../helpers/syntheticDocument";

/**
 * Batch 35 performance budgets: measured tone dimensions on the synthetic
 * 50,000-word fixture within 50 ms, and features plus measured dimensions
 * within 400 ms (tolerance 2, median of 5). Features for the first guard are
 * computed before the timer; the second guard includes them in the timer.
 */
const synthetic = buildSyntheticDocument({ words: 50_000, seed: 1 });
const TEXTS = synthetic.analysisText.split(/\r?\n\r?\n/).filter((text) => text.trim().length > 0);
const INPUTS = TEXTS.map((text, index) => ({ segmentId: `segment-${index}`, text }));
const INPUTS_WITH_FEATURES = INPUTS.map((input) => ({
  ...input,
  features: computeFeatures(input.text, []),
}));

describe("measured tone dimensions performance on 50,000 words", () => {
  it("maps precomputed features within 50 ms", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[tone-measured-perf] skipped (TF_PERF=skip): no measurement was recorded");
      return;
    }
    const medianMs = await measureMedian(() => {
      INPUTS_WITH_FEATURES.forEach((input) => {
        measuredDimensions(input);
      });
    });
    console.warn(
      `[tone-measured-perf] measured dimensions median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`,
    );
    expectWithinBudget(medianMs, 50, 2, "tone measured dimensions");
  });

  it("computes features plus measured dimensions within 400 ms", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[tone-measured-perf] skipped (TF_PERF=skip): no measurement was recorded");
      return;
    }
    const medianMs = await measureMedian(() => {
      INPUTS.forEach((input) => {
        const features = computeFeatures(input.text, []);
        measuredDimensions({ ...input, features });
      });
    });
    console.warn(
      `[tone-measured-perf] features + measured median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`,
    );
    expectWithinBudget(medianMs, 400, 2, "tone features + measured");
  });
});
