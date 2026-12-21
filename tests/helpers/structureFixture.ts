/**
 * Shared fixture for the shared document structure tests (Batch 14).
 *
 * Builds a schema-valid snapshot and formatting DTO from block specs with
 * exact offsets into one `fullText` string, so structure tests pin offsets and
 * parity without hand-assembling DTOs per file.
 */

import {
  DocumentNodeSchema,
  DocumentSnapshotSchema,
  type DocumentNode,
  type DocumentSnapshot,
} from "../../src/core/domain/DocumentSnapshot";
import {
  FormattingSnapshotSchema,
  type FormattingSnapshot,
} from "../../src/formatting/formattingSnapshot";

export interface StructureFixtureBlock {
  nodeId: string;
  type: DocumentNode["type"];
  text?: string;
  styleName?: string;
  omitRange?: boolean;
  range?: { startOffset?: number; endOffset?: number };
}

export interface StructureFixture {
  snapshot: DocumentSnapshot;
  formatting: FormattingSnapshot;
  fullText: string;
  analysisStart: number;
  analysisEnd: number;
}

export function makeStructureFixture(
  blocks: readonly StructureFixtureBlock[],
  options: {
    fullText?: string;
    analysisStart?: number;
    analysisEnd?: number;
    contentHash?: string;
    includeBodyNode?: boolean;
  } = {},
): StructureFixture {
  const computedFullText = blocks
    .map((block, index) => (index === 0 ? (block.text ?? "") : `\n\n${block.text ?? ""}`))
    .join("");
  const fullText = options.fullText ?? computedFullText;
  let cursor = 0;
  const nodes: DocumentNode[] = [];
  const paragraphs: Array<Record<string, unknown>> = [];
  if (options.includeBodyNode === true) {
    nodes.push(
      DocumentNodeSchema.parse({
        nodeId: "body",
        type: "body",
        sourcePath: "body",
        editable: true,
        includedInGovernance: true,
        includedInAIReview: true,
      }),
    );
  }
  blocks.forEach((block, index) => {
    const text = block.text ?? "";
    const startOffset = cursor;
    const endOffset = startOffset + text.length;
    cursor = endOffset + (index < blocks.length - 1 ? 2 : 0);
    const sourceRange = block.omitRange
      ? undefined
      : {
          nodeId: block.nodeId,
          paragraphIndex: index,
          ...(block.range?.startOffset === undefined
            ? { startOffset }
            : { startOffset: block.range.startOffset }),
          ...(block.range?.endOffset === undefined
            ? { endOffset }
            : { endOffset: block.range.endOffset }),
          structuralPath: `body/${block.type}/${index}`,
        };
    nodes.push(
      DocumentNodeSchema.parse({
        nodeId: block.nodeId,
        type: block.type,
        text,
        sourcePath: `body/${block.type}/${index}`,
        ...(sourceRange === undefined ? {} : { sourceRange }),
        editable: true,
        includedInGovernance: true,
        includedInAIReview: true,
      }),
    );
    paragraphs.push({
      index,
      nodeId: block.nodeId,
      sourcePath: `body/${block.type}/${index}`,
      text,
      styleName: block.styleName ?? (block.type === "heading" ? "Heading 1" : "Normal"),
    });
  });
  const snapshot = DocumentSnapshotSchema.parse({
    documentId: "structure-fixture",
    versionToken: "v1",
    contentHash: options.contentHash ?? "fixture-content-hash",
    structuralHash: "fixture-structural-hash",
    capturedAt: "2026-01-01T00:00:00.000Z",
    fullText,
    analysisText: fullText,
    analysisStart: options.analysisStart ?? 0,
    analysisEnd: options.analysisEnd ?? fullText.length,
    analysisTruncated: false,
    nodes,
  });
  const formatting = FormattingSnapshotSchema.parse({
    id: "structure-fixture",
    text: fullText,
    fullText,
    paragraphs,
    capturedAt: "2026-01-01T00:00:00.000Z",
    analysisStart: options.analysisStart ?? 0,
    analysisEnd: options.analysisEnd ?? fullText.length,
  });
  return {
    snapshot,
    formatting,
    fullText,
    analysisStart: options.analysisStart ?? 0,
    analysisEnd: options.analysisEnd ?? fullText.length,
  };
}
