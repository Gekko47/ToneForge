/**
 * The document-only fixture (Batch 13 / D5).
 *
 * It carries one occurrence of each verified profile-free check:
 * an unclosed curly quote (`language/delimiterPairing`), the ambiguous date
 * `05/03/2026` (`language/dateAmbiguous`), an empty `Heading 1` paragraph
 * (`integrity/emptyHeading`) and a paragraph carrying an unknown Word style
 * (`integrity/unknownStyle`). No profile is required to see all four.
 */
import {
  createAnalysisContext,
  type AnalysisCapabilities,
  type AnalysisContext,
} from "../../src/analysis/analysisContext";
import { documentOnlyPolicy } from "../../src/analysis/deterministic/documentOnlyPolicy";
import { DocumentNodeSchema } from "../../src/core/domain/DocumentSnapshot";
import type { GovernanceProfile } from "../../src/core/domain/GovernanceProfile";
import type { StyleProfile } from "../../src/core/domain/StyleProfile";
import type { FormattingSnapshot } from "../../src/formatting/formattingSnapshot";
import type { WordCapabilities } from "../../src/word/capabilityProbe";
import { reviewFormatting, reviewParagraph } from "./deterministicReview";

export const NO_PROFILE_PARAGRAPHS = {
  emptyHeading: "",
  unclosedQuote: "The report says “the works are complete.",
  ambiguousDate: "The inspection is due on 05/03/2026 and the file is closed.",
  unknownStyle: "This paragraph uses a custom style.",
} as const;

export const NO_PROFILE_TEXT = [
  NO_PROFILE_PARAGRAPHS.emptyHeading,
  NO_PROFILE_PARAGRAPHS.unclosedQuote,
  NO_PROFILE_PARAGRAPHS.ambiguousDate,
  NO_PROFILE_PARAGRAPHS.unknownStyle,
].join("\n\n");

const TEXT_PARAGRAPHS = [
  NO_PROFILE_PARAGRAPHS.emptyHeading,
  NO_PROFILE_PARAGRAPHS.unclosedQuote,
  NO_PROFILE_PARAGRAPHS.ambiguousDate,
  NO_PROFILE_PARAGRAPHS.unknownStyle,
] as const;

const PARAGRAPH_OFFSETS = TEXT_PARAGRAPHS.reduce<{ start: number; end: number }[]>(
  (offsets, text, index) => {
    const start = index === 0 ? 0 : (offsets[index - 1]?.end ?? 0) + 2;
    offsets.push({ start, end: start + text.length });
    return offsets;
  },
  [],
);

const HEADING_NODE_ID = "no-profile-heading-1";
const PARAGRAPH_NODE_IDS = ["no-profile-p1", "no-profile-p2", "no-profile-p3"] as const;

export const NO_PROFILE_FORMATTING: FormattingSnapshot = reviewFormatting([
  reviewParagraph(0, NO_PROFILE_PARAGRAPHS.emptyHeading, {
    styleName: "Heading 1",
    nodeId: HEADING_NODE_ID,
    sourcePath: "body/headings/0",
  }),
  reviewParagraph(1, NO_PROFILE_PARAGRAPHS.unclosedQuote, {
    nodeId: PARAGRAPH_NODE_IDS[0],
    sourcePath: "body/paragraphs/0",
  }),
  reviewParagraph(2, NO_PROFILE_PARAGRAPHS.ambiguousDate, {
    nodeId: PARAGRAPH_NODE_IDS[1],
    sourcePath: "body/paragraphs/1",
  }),
  reviewParagraph(3, NO_PROFILE_PARAGRAPHS.unknownStyle, {
    styleName: "Custom Report Style",
    nodeId: PARAGRAPH_NODE_IDS[2],
    sourcePath: "body/paragraphs/2",
  }),
]);

export const NO_PROFILE_NODES = [
  DocumentNodeSchema.parse({
    nodeId: "no-profile-body",
    type: "body",
    sourcePath: "body",
    editable: true,
    includedInGovernance: true,
    includedInAIReview: true,
  }),
  DocumentNodeSchema.parse({
    nodeId: HEADING_NODE_ID,
    type: "heading",
    text: NO_PROFILE_PARAGRAPHS.emptyHeading,
    sourcePath: "body/headings/0",
    sourceRange: {
      nodeId: HEADING_NODE_ID,
      paragraphIndex: 0,
      startOffset: PARAGRAPH_OFFSETS[0]?.start ?? 0,
      endOffset: PARAGRAPH_OFFSETS[0]?.end ?? 0,
    },
    editable: true,
    includedInGovernance: true,
    includedInAIReview: true,
  }),
  ...[0, 1, 2].map((index) =>
    DocumentNodeSchema.parse({
      nodeId: PARAGRAPH_NODE_IDS[index],
      type: "paragraph",
      text: TEXT_PARAGRAPHS[index + 1],
      sourcePath: `body/paragraphs/${index}`,
      sourceRange: {
        nodeId: PARAGRAPH_NODE_IDS[index],
        paragraphIndex: index + 1,
        startOffset: PARAGRAPH_OFFSETS[index + 1]?.start ?? 0,
        endOffset: PARAGRAPH_OFFSETS[index + 1]?.end ?? 0,
      },
      editable: true,
      includedInGovernance: true,
      includedInAIReview: true,
    }),
  ),
];

export const NO_PROFILE_CAPABILITIES: AnalysisCapabilities = {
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
  supportsHeadersFooters: true,
  supportsSections: true,
  supportsTrackedChangeInspection: true,
  supportsInsertOoxml: true,
  hostName: "Word",
  hostVersion: "16.0",
};

export const NO_PROFILE_WORD_CAPABILITIES: WordCapabilities = {
  ...NO_PROFILE_CAPABILITIES,
  supportsRibbonUpdate: true,
};

export interface NoProfileDocumentOptions {
  profile?: StyleProfile;
  policy?: GovernanceProfile;
  capabilities?: AnalysisCapabilities;
}

/** Build the host-neutral context the document-only service would acquire. */
export function createNoProfileDocumentContext(
  options: NoProfileDocumentOptions = {},
): AnalysisContext {
  const resolved = documentOnlyPolicy();
  return createAnalysisContext({
    snapshot: {
      documentId: "no-profile-document",
      versionToken: "v1",
      contentHash: "hash-no-profile-document",
      structuralHash: "struct-no-profile-document",
      capturedAt: "2026-01-01T00:00:00.000Z",
      fullText: NO_PROFILE_TEXT,
      analysisText: NO_PROFILE_TEXT,
      analysisStart: 0,
      analysisEnd: NO_PROFILE_TEXT.length,
      analysisTruncated: false,
      nodes: NO_PROFILE_NODES,
    },
    formatting: NO_PROFILE_FORMATTING,
    profile: options.profile ?? resolved.profile,
    policy: options.policy ?? resolved.governance,
    capabilities: options.capabilities ?? NO_PROFILE_CAPABILITIES,
    acquisition: {
      runId: "no-profile-fixture",
      acquisitionReadCount: 1,
      syncCount: 1,
      analyzedCharacterCount: NO_PROFILE_TEXT.length,
      completeDocumentCharacterCount: NO_PROFILE_TEXT.length,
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
