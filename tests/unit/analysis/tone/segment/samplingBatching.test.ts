import { describe, expect, it } from "vitest";
import { buildTonePreflight, planToneRun } from "../../../../../src/analysis/tone/preflight";
import { batchSegments } from "../../../../../src/analysis/tone/segment/batcher";
import { sampleSegments } from "../../../../../src/analysis/tone/segment/sampler";
import type { SegmentationResult } from "../../../../../src/analysis/tone/segment/segmenter";
import { sectionsOf, segment } from "./segmentFixture";

const segmentation = (segments: SegmentationResult["segments"]): SegmentationResult => ({
  segments,
  skippedSegments: 2,
  eligibleCharacters: 0,
  excludedCharacters: 0,
  excludedByReason: {},
});

describe("batchSegments", () => {
  it("bounds batches by segment count and characters without splitting", () => {
    const many = Array.from({ length: 30 }, (_unused, index) => segment(`s${index}`, "a", 100, 10));
    expect(batchSegments(many).map((batch) => batch.segments.length)).toEqual(Array(10).fill(3));
    const large = [segment("a", "a", 100, 4000), segment("b", "a", 100, 4000)];
    expect(batchSegments(large).map((batch) => batch.characters)).toEqual([4000, 4000]);
    expect(batchSegments([segment("huge", "a", 100, 9000)])).toHaveLength(1);
    expect(batchSegments([])).toEqual([]);
  });
});

describe("sampleSegments", () => {
  it("leaves a small document untouched", () => {
    const segments = sectionsOf(3, 3);
    expect(sampleSegments(segments, 120)).toMatchObject({ sampled: false, segments });
  });

  it("keeps every section's first and last segment when they fit", () => {
    const segments = sectionsOf(10, 20);
    const result = sampleSegments(segments, 120);
    expect(result.segments).toHaveLength(120);
    expect(result).toMatchObject({ sectionsOmitted: 0, edgePairCoverageLimited: false });
    const ids = new Set(result.segments.map((entry) => entry.segmentId));
    expect(ids.has("s9-0") && ids.has("s9-19")).toBe(true);
    expect(sampleSegments(segments, 120).segments).toEqual(result.segments);
  });

  it("keeps one per section and discloses lost edges", () => {
    const result = sampleSegments(sectionsOf(100, 3), 120);
    expect(result.segments).toHaveLength(120);
    expect(result).toMatchObject({ sectionsOmitted: 0, edgePairCoverageLimited: true });
  });

  it("discloses omitted sections when not even one each fits", () => {
    const result = sampleSegments(sectionsOf(200, 2), 120);
    expect(result.segments).toHaveLength(120);
    expect(result.sectionsOmitted).toBe(80);
    expect(result.segmentsOmitted).toBe(280);
  });
});

describe("buildTonePreflight", () => {
  it("estimates Quick and Full and defaults to Quick only past the Quick cap", () => {
    const small = buildTonePreflight(segmentation(sectionsOf(2, 2)));
    expect(small.defaultScope).toBe("full");
    expect(small.full).toMatchObject({
      sections: 2,
      segments: 4,
      characters: 2000,
      batches: 2,
      estimatedRounds: 1,
      adjudicationCap: 24,
      sampled: false,
    });
    expect(small.formula).toBe("rounds = ceil(batches / 3)");
    const large = buildTonePreflight(segmentation(sectionsOf(20, 10)));
    expect(large.defaultScope).toBe("quick");
    expect(large.quick.segments).toBe(120);
    expect(large.full.segments).toBe(200);
    expect(planToneRun(segmentation(sectionsOf(20, 10)), "quick").batches.length).toBe(
      large.quick.batches,
    );
  });
});
