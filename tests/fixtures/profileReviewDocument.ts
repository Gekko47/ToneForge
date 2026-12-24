/**
 * Host-neutral profile-aware deterministic review fixture.
 *
 * Builds one analysis context from the profile and governance policy the
 * service supplied, so a workspace test exercises the real acquisition inputs
 * and the real deterministic engine without Word.
 */
import {
  createAnalysisContext,
  type AnalysisCapabilities,
  type AnalysisContext,
} from "../../src/analysis/analysisContext";
import { DocumentNodeSchema } from "../../src/core/domain/DocumentSnapshot";
import type { GovernanceProfile } from "../../src/core/domain/GovernanceProfile";
import type { StyleProfile } from "../../src/core/domain/StyleProfile";
import { reviewFormatting, reviewParagraph } from "./deterministicReview";

export interface ProfileReviewDocumentOptions {
  profile: StyleProfile;
  policy: GovernanceProfile;
  capabilities: AnalysisCapabilities;
  text: string;
  documentId?: string;
  contentHash?: string;
}

const TIMESTAMP = "2026-01-01T00:00:00.000Z";

export function createProfileReviewContext(options: ProfileReviewDocumentOptions): AnalysisContext {
  const { text, profile, policy, capabilities } = options;
  const documentId = options.documentId ?? "profile-review-document";
  const contentHash = options.contentHash ?? "hash-profile-review-document";
  const paragraphId = "profile-review-p1";
  const nodes = [
    DocumentNodeSchema.parse({
      nodeId: "profile-review-body",
      type: "body",
      sourcePath: "body",
      editable: true,
      includedInGovernance: true,
      includedInAIReview: true,
    }),
    DocumentNodeSchema.parse({
      nodeId: paragraphId,
      type: "paragraph",
      text,
      sourcePath: "body/paragraphs/0",
      sourceRange: {
        nodeId: paragraphId,
        paragraphIndex: 0,
        startOffset: 0,
        endOffset: text.length,
      },
      editable: true,
      includedInGovernance: true,
      includedInAIReview: true,
    }),
  ];
  return createAnalysisContext({
    snapshot: {
      documentId,
      versionToken: "v1",
      contentHash,
      structuralHash: "struct-profile-review-document",
      capturedAt: TIMESTAMP,
      fullText: text,
      analysisText: text,
      analysisStart: 0,
      analysisEnd: text.length,
      analysisTruncated: false,
      nodes,
    },
    formatting: reviewFormatting([
      reviewParagraph(0, text, { nodeId: paragraphId, sourcePath: "body/paragraphs/0" }),
    ]),
    profile,
    policy,
    capabilities,
    acquisition: {
      runId: "profile-review-fixture",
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
  });
}
