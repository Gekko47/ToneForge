import { describe, expect, it } from "vitest";

import { buildSyntheticDocument, countWords } from "../../helpers/syntheticDocument";
import { measureMedian, perfGuardsSkipped } from "../../helpers/perfBudget";
import {
  createAnalysisContext,
  type AnalysisCapabilities,
} from "../../../src/analysis/analysisContext";
import { runDeterministicReview } from "../../../src/analysis/deterministic/deterministicReviewEngine";
import { DocumentSnapshotSchema } from "../../../src/core/domain/DocumentSnapshot";
import { createGovernanceProfile } from "../../../src/core/domain/GovernanceProfile";
import { createEmptyProfile } from "../../../src/core/domain/StyleProfile";

/**
 * Existing deterministic-review regression baseline (Batch 3 / W0.3).
 *
 * The median of five runs on the synthetic 50,000-word fixture is printed and
 * copied into `docs/perf-baselines.md`. Later batches compare against that
 * recorded figure (new rules may add at most 25%). No budget is invented here:
 * the point of this test is to measure the existing engine on the fixed
 * fixture, not to fail on an unmeasured guess.
 */
const CAPABILITIES: AnalysisCapabilities = {
  supportsInsertText: true,
  supportsReplaceText: true,
  supportsInsertParagraph: true,
  supportsInsertBreak: true,
  supportsStyles: true,
  supportsParagraphFormat: true,
  supportsCharacterFormat: true,
  supportsResetCharacterFormatting: true,
  supportsListLevel: true,
  supportsRevisions: true,
  supportsSelection: true,
  supportsRangedReplacement: true,
  supportsParagraphResolution: true,
  supportsHighlight: true,
  supportsContextMenuApi: true,
  supportsTables: true,
  supportsHeadersFooters: false,
  supportsSections: false,
  hostName: "Word",
  hostVersion: "16.0",
};

function baselineContext() {
  const doc = buildSyntheticDocument({ words: 50_000, seed: 1 });
  const profile = createEmptyProfile("Synthetic deterministic baseline");
  const policy = createGovernanceProfile(profile);
  const snapshot = DocumentSnapshotSchema.parse({
    documentId: "synthetic-baseline",
    versionToken: "v1",
    contentHash: "baseline-hash",
    structuralHash: "baseline-structural-hash",
    capturedAt: "2026-01-01T00:00:00.000Z",
    fullText: doc.analysisText,
    analysisText: doc.analysisText,
    analysisStart: 0,
    analysisEnd: doc.analysisText.length,
    analysisTruncated: false,
    nodes: [...doc.nodes],
  });
  return createAnalysisContext({
    snapshot,
    formatting: doc.formatting,
    profile,
    policy,
    capabilities: CAPABILITIES,
    acquisition: {
      runId: "synthetic-baseline",
      acquisitionReadCount: 1,
      syncCount: 1,
      analyzedCharacterCount: doc.analysisText.length,
      completeDocumentCharacterCount: doc.analysisText.length,
      fullBodyReadCount: 1,
      paragraphCollectionRead: true,
      structuralCoverage: "complete",
      unsupported: [],
      notAttempted: [],
      incremental: false,
      incrementalReason: "none",
    },
  });
}

describe("deterministic review baseline on the synthetic 50,000-word fixture", () => {
  it("runs the existing engine and records the median of five runs", async () => {
    const doc = buildSyntheticDocument({ words: 50_000, seed: 1 });
    expect(countWords(doc.analysisText)).toBeGreaterThanOrEqual(47_500);
    const context = baselineContext();
    const report = await runDeterministicReview({ context });
    expect(report.reviewType).toBe("deterministic");
    expect(report.findings.length).toBe(report.summary.total);

    if (perfGuardsSkipped()) {
      console.warn("[deterministic-baseline] skipped (TF_PERF=skip): no measurement was recorded");
      return;
    }

    const medianMs = await measureMedian(async () => {
      await runDeterministicReview({ context });
    });
    console.warn(
      `[deterministic-baseline] deterministic review median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms (Node ${process.version})`,
    );
    expect(Number.isFinite(medianMs)).toBe(true);
    expect(medianMs).toBeGreaterThan(0);
  }, 60_000);
});
