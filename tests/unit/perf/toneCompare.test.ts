import { describe, it } from "vitest";
import { resolveBaseline } from "../../../src/analysis/tone/baseline/resolveBaseline";
import { aggregateObservations } from "../../../src/analysis/tone/compare/aggregate";
import { detectDepartures } from "../../../src/analysis/tone/compare/departures";
import { observed } from "../analysis/tone/compare/observationFixture";
import { expectWithinBudget, measureMedian, perfGuardsSkipped } from "../../helpers/perfBudget";

/** Batch 39 budget: aggregation and comparison for 50,000 words within 100 ms. */
const entries = Array.from({ length: 400 }, (_unused, index) =>
  observed({
    id: `seg${index}`,
    section: `section-${Math.floor(index / 10)}`,
    words: 125,
    values: [
      { field: "assertionStyle.strength", value: index % 7 === 0 ? "categorical" : "qualified" },
      { field: "register.primary", value: index % 11 === 0 ? "plain" : "expert" },
      { field: "voice.person", value: index % 13 === 0 ? "first" : "impersonal" },
      { field: "sentenceArchitecture.targetWords", value: 15 + (index % 20) },
    ],
  }),
);

describe("tone comparison performance on 50,000 words", () => {
  it("aggregates and detects departures within 100 ms", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[tone-compare-perf] skipped (TF_PERF=skip): no measurement was recorded");
      return;
    }
    const medianMs = await measureMedian(() => {
      const baselines = resolveBaseline({ aggregate: aggregateObservations(entries) });
      detectDepartures({ entries, baselines });
    });
    console.warn(
      `[tone-compare-perf] aggregate + departures median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`,
    );
    expectWithinBudget(medianMs, 100, 2, "tone comparison");
  });
});
