/** The UK expert report starting profile finds nothing in a well-edited report (ST-22). */
import { describe, expect, it } from "vitest";
import {
  createAnalysisContext,
  type AnalysisCapabilities,
} from "../../../../src/analysis/analysisContext";
import { runDeterministicReview } from "../../../../src/analysis/deterministic/deterministicReviewEngine";
import { DocumentSnapshotSchema } from "../../../../src/core/domain/DocumentSnapshot";
import { createExpertReportProfile } from "../../../../src/core/domain/expertReportProfile";
import { createGovernanceProfile } from "../../../../src/core/domain/GovernanceProfile";
import { FormattingSnapshotSchema } from "../../../../src/formatting/formattingSnapshot";
import { FINISHED_REPORTS } from "../../../fixtures/finishedReports";
import { inventedNodes, tablesIn } from "../../../helpers/invented";

const ALL_CAPABILITIES: AnalysisCapabilities = {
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

async function review(lines: readonly string[]) {
  const nodes = inventedNodes(lines);
  const text = nodes.map((node) => node.text ?? "").join("\n");
  const at = "2026-01-01T00:00:00.000Z";
  const profile = createExpertReportProfile();
  const snapshot = DocumentSnapshotSchema.parse({
    documentId: "invented",
    versionToken: "v1",
    contentHash: "c",
    structuralHash: "s",
    capturedAt: at,
    fullText: text,
    analysisText: text,
    analysisStart: 0,
    analysisEnd: text.length,
    nodes,
  });
  const formatting = FormattingSnapshotSchema.parse({
    id: "invented",
    text,
    fullText: text,
    capturedAt: at,
    paragraphs: nodes.map((node, index) => ({
      index,
      nodeId: node.nodeId,
      sourcePath: node.sourcePath,
      text: node.text ?? "",
      styleName: node.type === "heading" ? "Heading 1" : "Normal",
    })),
    tables: tablesIn(lines).map((rows, index) => ({
      index,
      text: rows.map((row) => row.join("\t")).join("\n"),
      rowCount: rows.length,
      headerRowCount: 1,
    })),
  });
  return runDeterministicReview({
    context: createAnalysisContext({
      snapshot,
      formatting,
      profile,
      policy: createGovernanceProfile(profile),
      capabilities: ALL_CAPABILITIES,
      acquisition: {
        runId: "invented",
        acquisitionReadCount: 1,
        syncCount: 1,
        analyzedCharacterCount: text.length,
        completeDocumentCharacterCount: text.length,
        fullBodyReadCount: 1,
        paragraphCollectionRead: true,
        structuralCoverage: "complete",
        unsupported: [],
        notAttempted: [],
        incremental: false,
        incrementalReason: "none",
      },
    }),
  });
}

describe("the UK expert report profile", () => {
  it.each(Object.entries(FINISHED_REPORTS))("finds nothing in the %s report", async (_n, lines) => {
    const { findings } = await review(lines);
    expect(findings.map(({ ruleId, message, evidence }) => [ruleId, message, evidence])).toEqual(
      [],
    );
  });

  it("works out the dates, sums and tables, and says how many it read", async () => {
    const { figures, sources } = await review(FINISHED_REPORTS.quantum);
    expect(figures).toMatchObject({ tableTotals: 3 });
    expect(figures?.sums).toBeGreaterThanOrEqual(5);
    expect(sources?.status).toBe("none");
  });

  it("reports what the house style rules out", async () => {
    const { findings } = await review(["The organization didn't pay £1000 on 03/04/2021."]);
    expect(findings.map(({ evidence }) => evidence)).toEqual(
      expect.arrayContaining(["organization", "didn't", "03/04/2021"]),
    );
  });
});
