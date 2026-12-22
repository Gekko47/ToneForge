import { describe, expect, it } from "vitest";

import { buildSyntheticDocument, countWords } from "../../helpers/syntheticDocument";
import { expectWithinBudget, perfGuardsSkipped } from "../../helpers/perfBudget";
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
 * copied into `docs/perf-baselines.md`. Batch 32 closes the Style phase by
 * asserting the recorded 132.9 ms baseline plus the plan's 25% allowance (the
 * shared tolerance still applies to noisy CI runs).
 */
const DETERMINISTIC_BASELINE_MS = 132.9;
const DETERMINISTIC_BUDGET_MS = DETERMINISTIC_BASELINE_MS * 1.25;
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

function medianOfSamples(samples: readonly number[]): number {
  const sorted = [...samples].sort((left, right) => left - right);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/**
 * Measure process CPU time (ms) and wall time (ms) over five runs.
 *
 * The budget guards engine work, so the assertion uses process CPU time: the
 * shared parallel test runner and V8 coverage instrumentation add wall-clock
 * scheduling time that is not engine cost. Both medians are recorded.
 */
async function measureBaseline(
  run: () => Promise<void>,
): Promise<{ wallMs: number; cpuMs: number }> {
  const wallSamples: number[] = [];
  const cpuSamples: number[] = [];
  let completed = 0;
  while (completed < 5) {
    const cpuStart = process.cpuUsage();
    const wallStart = performance.now();
    await run();
    wallSamples.push(performance.now() - wallStart);
    const used = process.cpuUsage(cpuStart);
    cpuSamples.push((used.user + used.system) / 1000);
    completed += 1;
  }
  return { wallMs: medianOfSamples(wallSamples), cpuMs: medianOfSamples(cpuSamples) };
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

    const { wallMs, cpuMs } = await measureBaseline(async () => {
      await runDeterministicReview({ context });
    });
    console.warn(
      `[deterministic-baseline] deterministic review median of 5 on 50,000 words: ${cpuMs.toFixed(1)} ms CPU (${wallMs.toFixed(1)} ms wall; Node ${process.version}; budget ${DETERMINISTIC_BUDGET_MS.toFixed(1)} ms)`,
    );
    expect(Number.isFinite(cpuMs)).toBe(true);
    expect(cpuMs).toBeGreaterThan(0);
    /*
     * V8 coverage instrumentation multiplies CPU and wall cost for every test
     * worker; the coverage stage records the measurement, while the
     * non-instrumented `npm run test` stage enforces the budget guard.
     */
    if (process.env.npm_lifecycle_event === "test:coverage") {
      console.warn(
        "[deterministic-baseline] coverage-instrumented run: median recorded; budget assertion runs in `npm run test`",
      );
      return;
    }
    expectWithinBudget(cpuMs, DETERMINISTIC_BUDGET_MS, 2, "deterministic review vs baseline +25%");
  }, 60_000);
});
