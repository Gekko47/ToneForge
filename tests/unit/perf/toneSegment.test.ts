import { describe, it } from "vitest";
import { buildStructure } from "../../../src/analysis/structure/buildStructure";
import { buildTonePreflight } from "../../../src/analysis/tone/preflight";
import { segmentStructure } from "../../../src/analysis/tone/segment/segmenter";
import { DocumentSnapshotSchema } from "../../../src/core/domain/DocumentSnapshot";
import { expectWithinBudget, measureMedian, perfGuardsSkipped } from "../../helpers/perfBudget";
import { buildSyntheticDocument } from "../../helpers/syntheticDocument";

/** Batch 36 budget: segmentation and batching on 50,000 words within 50 ms. */
const synthetic = buildSyntheticDocument({ words: 50_000, seed: 1 });
const structure = buildStructure({
  snapshot: DocumentSnapshotSchema.parse({
    documentId: "perf-segment",
    versionToken: "v1",
    contentHash: "perf-hash",
    structuralHash: "perf-structural",
    capturedAt: "2026-01-01T00:00:00.000Z",
    fullText: synthetic.analysisText,
    analysisText: synthetic.analysisText,
    nodes: [...synthetic.nodes],
  }),
  formatting: synthetic.formatting,
  fullText: synthetic.analysisText,
  analysisStart: 0,
  analysisEnd: synthetic.analysisText.length,
});

describe("tone segmentation performance on 50,000 words", () => {
  it("segments and batches within 50 ms", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[tone-segment-perf] skipped (TF_PERF=skip): no measurement was recorded");
      return;
    }
    const medianMs = await measureMedian(() => {
      buildTonePreflight(segmentStructure(structure));
    });
    console.warn(
      `[tone-segment-perf] segment + preflight median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`,
    );
    // Instrumentation makes this several times slower, so coverage only records it.
    if (process.env.npm_lifecycle_event === "test:coverage") return;
    expectWithinBudget(medianMs, 50, 2, "tone segmentation");
  });
});
