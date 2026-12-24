/**
 * The four cases every dimension is held to: a departure, consistency, an
 * explained variation and too little evidence. All inputs are synthetic.
 */
import { describe, expect, it } from "vitest";
import { resolveBaseline } from "../../../../../src/analysis/tone/baseline/resolveBaseline";
import {
  aggregateObservations,
  type WeightedObservation,
} from "../../../../../src/analysis/tone/compare/aggregate";
import { computeFeatures } from "../../../../../src/analysis/tone/measure/features";
import { measuredDimensions } from "../../../../../src/analysis/tone/measure/measuredDimensions";
import { detectDepartures } from "../../../../../src/analysis/tone/compare/departures";
import { toneDimensionById } from "../../../../../src/analysis/tone/contracts/dimensions";
import type { SectionFunction } from "../../../../../src/analysis/structure/types";
import type { DimensionFixture } from "../../../../fixtures/tone/types";
import { observed } from "../compare/observationFixture";

export interface CaseOutcome {
  readonly flagged: boolean;
  readonly expected: boolean;
  readonly listedOnStrip: boolean;
}

/** Nine usual sections, then `odd` sections reading differently. */
export function compare(
  item: DimensionFixture,
  fn: SectionFunction,
  options: { odd?: boolean; weak?: boolean } = {},
): CaseOutcome {
  const usual = Array.from({ length: 9 }, (_unused, index) =>
    observed({ id: `u${index}`, section: `u${index}`, values: [item.usual], fn }),
  );
  const rest: WeightedObservation[] = ["x", "y", "z"].map((id) =>
    observed({
      id,
      section: id,
      values: [options.odd === false ? item.usual : item.odd],
      fn,
      ...(options.weak === true ? { confidence: "low" as const, words: 20 } : {}),
    }),
  );
  const entries = [...usual, ...rest];
  const baselines = resolveBaseline({ aggregate: aggregateObservations(entries) });
  const result = detectDepartures({ entries, baselines });
  const found = result.candidates.filter((entry) => entry.dimension === item.dimension);
  return {
    flagged: found.length > 0,
    expected: found.some((entry) => entry.expected),
    listedOnStrip: result.descriptive.some((entry) => entry.dimension === item.dimension),
  };
}

export function describeDimensions(title: string, fixtures: readonly DimensionFixture[]): void {
  describe(title, () => {
    fixtures.forEach((item) => {
      const descriptive = toneDimensionById(item.dimension).surface === "descriptive";
      const conclusionOnly = item.dimension === "T16";
      const usualFn: SectionFunction = conclusionOnly ? "recommendations" : "analysis";

      describe(item.dimension, () => {
        it("reports a genuine departure", () => {
          const outcome = compare(item, usualFn);
          expect(descriptive ? outcome.listedOnStrip : outcome.flagged).toBe(true);
          if (descriptive) expect(outcome.flagged).toBe(false);
        });

        it("stays quiet when the document is consistent", () => {
          const outcome = compare(item, usualFn, { odd: false });
          expect(outcome).toMatchObject({ flagged: false, listedOnStrip: false });
        });

        it("treats a variation the section purpose explains as expected", () => {
          if (item.expectedIn === null || descriptive) return;
          const outcome = compare(item, item.expectedIn);
          expect(outcome.flagged && !outcome.expected).toBe(false);
        });

        it("says nothing on evidence that is too weak", () => {
          // Measured dimensions are withheld at source on short text; model ones by confidence.
          if (toneDimensionById(item.dimension).model) {
            expect(compare(item, usualFn, { weak: true }).flagged).toBe(false);
            return;
          }
          const text = "It was late.";
          const measured = measuredDimensions({
            segmentId: "s",
            text,
            features: computeFeatures(text),
          });
          expect(measured.find((entry) => entry.dimension === item.dimension)).toMatchObject({
            applicable: false,
          });
        });
      });
    });
  });
}
