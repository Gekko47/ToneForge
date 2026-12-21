import { describe, expect, it } from "vitest";
import { buildStructure, diffBlocks } from "../../../src/analysis/structure/buildStructure";
import { DocumentSnapshotSchema } from "../../../src/core/domain/DocumentSnapshot";
import { expectWithinBudget, measureMedian, perfGuardsSkipped } from "../../helpers/perfBudget";
import { buildSyntheticDocument, editBlock } from "../../helpers/syntheticDocument";

/**
 * Batch 14 performance budgets: structure map ≤ 50 ms and diff ≤ 30 ms on the
 * synthetic 50,000-word fixture. Budgets use the shared tolerance (×2) and are
 * engineering ceilings, not release claims.
 */
describe("shared structure performance on 50,000 words", () => {
  const synthetic = buildSyntheticDocument({ words: 50_000, seed: 1 });
  const snapshot = DocumentSnapshotSchema.parse({
    documentId: "perf-structure",
    versionToken: "v1",
    contentHash: "perf-hash",
    structuralHash: "perf-structural",
    capturedAt: "2026-01-01T00:00:00.000Z",
    fullText: synthetic.analysisText,
    analysisText: synthetic.analysisText,
    nodes: [...synthetic.nodes],
  });
  const input = {
    snapshot,
    formatting: synthetic.formatting,
    fullText: synthetic.analysisText,
    analysisStart: 0,
    analysisEnd: synthetic.analysisText.length,
  };
  const previous = buildStructure(input).blocks;
  const edited = editBlock(synthetic, 10, "An edited paragraph with different words.");
  const next = buildStructure({
    ...input,
    formatting: edited.formatting,
    fullText: edited.analysisText,
    analysisEnd: edited.analysisText.length,
    snapshot: DocumentSnapshotSchema.parse({
      ...snapshot,
      fullText: edited.analysisText,
      analysisText: edited.analysisText,
      nodes: [...edited.nodes],
    }),
  }).blocks;

  it("maps the 50,000-word fixture within 50 ms", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[structure-perf] skipped (TF_PERF=skip): no measurement was recorded");
      return;
    }
    const medianMs = await measureMedian(() => {
      buildStructure(input);
    });
    console.warn(`[structure-perf] map median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`);
    expectWithinBudget(medianMs, 50, 2, "structure map");
  });

  it("diffs two 50,000-word structures within 30 ms", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[structure-perf] diff skipped (TF_PERF=skip): no measurement was recorded");
      return;
    }
    expect(diffBlocks(previous, next).changed).toHaveLength(1);
    const medianMs = await measureMedian(() => {
      diffBlocks(previous, next);
    });
    console.warn(`[structure-perf] diff median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`);
    expectWithinBudget(medianMs, 30, 2, "structure diff");
  });
});
