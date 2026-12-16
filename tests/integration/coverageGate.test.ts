import { describe, expect, it } from "vitest";
import { createAnalysisContext } from "../../src/analysis/analysisContext";
import type { AnalysisCapabilities } from "../../src/analysis/analysisContext";
import { buildCoverage } from "../../src/analysis/coverage";
import { buildDeterministicCoverage } from "../../src/analysis/deterministic/coverage";
import { toRevisionsCsv } from "../../src/changes/exportAdapter";
import {
  createGovernanceProfile,
  ScopePolicySchema,
} from "../../src/core/domain/GovernanceProfile";
import { createChangePlan } from "../../src/core/domain/ChangePlan";
import { DocumentNodeSchema } from "../../src/core/domain/DocumentSnapshot";
import { StyleProfileSchema } from "../../src/core/domain/StyleProfile";
import { applyReviewedPlan } from "../../src/reformat/orchestrator";
import { SAMPLE_PROFILE } from "../fixtures/sampleDocs";

const PROFILE = StyleProfileSchema.parse(SAMPLE_PROFILE);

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
  supportsTables: false,
  supportsHeadersFooters: false,
  supportsSections: false,
  hostName: "Word",
  hostVersion: "16.0",
};

function sharedCoverageWithMandatoryTableBlocker() {
  const text = "A body paragraph.";
  const basePolicy = createGovernanceProfile(PROFILE, "coverage-gate");
  const policy = {
    ...basePolicy,
    scope: ScopePolicySchema.parse({
      ...basePolicy.scope,
      mandatoryScopes: ["body", "headings", "tables"],
    }),
  };
  const context = createAnalysisContext({
    snapshot: {
      documentId: "doc-1",
      versionToken: "v1",
      contentHash: "hash-1",
      structuralHash: "struct-1",
      capturedAt: "2026-01-01T00:00:00.000Z",
      fullText: text,
      analysisText: text,
      analysisStart: 0,
      analysisEnd: text.length,
      analysisTruncated: false,
      nodes: [
        DocumentNodeSchema.parse({ nodeId: "body", type: "body", sourcePath: "body" }),
        DocumentNodeSchema.parse({
          nodeId: "p-1",
          type: "paragraph",
          text,
          sourcePath: "body/paragraph/0",
        }),
      ],
    },
    formatting: {
      id: "coverage-gate",
      text,
      fullText: text,
      paragraphs: [],
      capturedAt: "2026-01-01T00:00:00.000Z",
    },
    profile: PROFILE,
    policy,
    capabilities: CAPABILITIES,
    acquisition: {
      runId: "coverage-gate",
      acquisitionReadCount: 1,
      syncCount: 2,
      analyzedCharacterCount: text.length,
      completeDocumentCharacterCount: text.length,
      fullBodyReadCount: 1,
      paragraphCollectionRead: true,
      structuralCoverage: "partial",
      unsupported: ["tables"],
      notAttempted: [],
      incremental: false,
      incrementalReason: "none",
    },
  });
  const deterministicCoverage = buildDeterministicCoverage({ context });
  const shared = buildCoverage({
    nodes: context.nodes,
    acquisition: context.acquisition,
    deterministicCoverage,
  });
  return { deterministicCoverage, shared };
}

function plan() {
  return createChangePlan("hash-1", "doc-1", [], [], { schemaVersion: 2 });
}

describe("incomplete deterministic coverage blocks apply and export", () => {
  it("propagates a mandatory-scope blocker into the shared coverage report", () => {
    const { deterministicCoverage, shared } = sharedCoverageWithMandatoryTableBlocker();

    expect(deterministicCoverage.complete).toBe(false);
    expect(deterministicCoverage.blockers.some((blocker) => blocker.scope === "tables")).toBe(true);
    expect(shared.complete).toBe(false);
    expect(shared.unprocessed.some((reason) => /tables is required/.test(reason))).toBe(true);
  });

  it("refuses reviewed apply when the shared coverage carries a deterministic blocker", async () => {
    const { shared } = sharedCoverageWithMandatoryTableBlocker();
    const result = await applyReviewedPlan({ plan: plan(), coverage: shared });

    expect(result.applied).toBe(false);
    expect(result.verified).toBe(false);
    expect(result.verificationError).toBe("Incomplete coverage blocks reviewed apply.");
  });

  it("refuses CSV export when the shared coverage carries a deterministic blocker", () => {
    const { shared } = sharedCoverageWithMandatoryTableBlocker();

    expect(() => toRevisionsCsv([], [], shared)).toThrow(/FAILED_COVERAGE/);
  });
});
