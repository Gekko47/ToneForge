/**
 * Shared fixtures for the Batch 18 variant-kit tests.
 *
 * Pure builders only: no Office host, no network. The Word-facing engine tests
 * above this kit already cover acquisition; these construct the DTOs directly.
 */
import {
  createAnalysisContext,
  type AnalysisCapabilities,
} from "../../../../src/analysis/analysisContext";
import {
  DeterministicFindingSchema,
  type DeterministicFinding,
  type DeterministicRuleContext,
} from "../../../../src/analysis/deterministic/contracts";
import {
  DocumentNodeSchema,
  type DocumentNode,
} from "../../../../src/core/domain/DocumentSnapshot";
import { createGovernanceProfile } from "../../../../src/core/domain/GovernanceProfile";
import { resolveResolvedPolicy } from "../../../../src/core/domain/ResolvedPolicy";
import {
  createEmptyProfile,
  deterministicProfileOf,
  type StyleProfile,
} from "../../../../src/core/domain/StyleProfile";

export const TEST_CAPABILITIES: AnalysisCapabilities = {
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

export interface MakeNodeOptions {
  readonly nodeId?: string;
  readonly includedInGovernance?: boolean;
  readonly editable?: boolean;
  readonly omitSourceRange?: boolean;
  readonly type?: DocumentNode["type"];
}

export function makeNode(
  text: string,
  startOffset: number,
  options: MakeNodeOptions = {},
): DocumentNode {
  const nodeId = options.nodeId ?? `node-${startOffset}`;
  return DocumentNodeSchema.parse({
    nodeId,
    type: options.type ?? "paragraph",
    text,
    sourcePath: `body/paragraph/${startOffset}`,
    ...(options.omitSourceRange === true
      ? {}
      : {
          sourceRange: {
            nodeId,
            paragraphIndex: 0,
            startOffset,
            endOffset: startOffset + text.length,
          },
        }),
    editable: options.editable ?? true,
    includedInGovernance: options.includedInGovernance ?? true,
    includedInAIReview: true,
  });
}

export function makeRuleContext(input: {
  readonly nodes: readonly DocumentNode[];
  readonly fullText?: string;
  readonly analysisText?: string;
  readonly analysisStart?: number;
  readonly profile?: StyleProfile;
  readonly paragraphs?: readonly { readonly nodeId: string; readonly styleName: string }[];
}): DeterministicRuleContext {
  const profile = input.profile ?? createEmptyProfile("Variant test");
  const fullText = input.fullText ?? input.nodes.map((node) => node.text ?? "").join("\n");
  const analysisStart = input.analysisStart ?? 0;
  const analysisText =
    input.analysisText ?? fullText.slice(analysisStart, analysisStart + fullText.length);
  const governance = createGovernanceProfile(profile);
  const policy = resolveResolvedPolicy(profile, governance);
  const context = createAnalysisContext({
    snapshot: {
      documentId: "variant-test-doc",
      versionToken: "v1",
      contentHash: "variant-hash",
      structuralHash: "variant-structural",
      capturedAt: "2026-01-01T00:00:00.000Z",
      fullText,
      analysisText,
      analysisStart,
      analysisEnd: analysisStart + analysisText.length,
      analysisTruncated: false,
      nodes: [...input.nodes],
    },
    formatting: {
      id: "variant-test",
      text: analysisText,
      fullText: analysisText,
      paragraphs: (input.paragraphs ?? []).map((paragraph, index) => ({
        index,
        nodeId: paragraph.nodeId,
        text: "",
        styleName: paragraph.styleName,
      })),
      capturedAt: "2026-01-01T00:00:00.000Z",
    },
    profile,
    policy: governance,
    capabilities: TEST_CAPABILITIES,
    acquisition: {
      runId: "variant-test",
      acquisitionReadCount: 1,
      syncCount: 1,
      analyzedCharacterCount: analysisText.length,
      completeDocumentCharacterCount: analysisText.length,
      fullBodyReadCount: 1,
      paragraphCollectionRead: true,
      structuralCoverage: "complete",
      unsupported: [],
      notAttempted: [],
      incremental: false,
      incrementalReason: "none",
    },
  });
  return {
    context,
    profile: deterministicProfileOf(policy.profile),
    policy,
    examinedNodes: [...input.nodes],
  };
}

export function makeFinding(
  id: string,
  groupKey: string,
  options: {
    readonly safeBatchKey?: string;
    readonly classification?: "internal_inconsistency" | "possible_inconsistency";
  } = {},
): DeterministicFinding {
  return DeterministicFindingSchema.parse({
    id,
    kind: "deterministic",
    category: "language.variant.spelling",
    range: { start: 0, end: 1, unit: "character" },
    message: "A variant occurrence.",
    severity: "warning",
    confidence: 1,
    ruleId: "language/variantSpelling",
    deterministic: {
      profilePath: "variants.spelling",
      groupKey,
      classification: options.classification ?? "internal_inconsistency",
      ...(options.safeBatchKey === undefined ? {} : { safeBatchKey: options.safeBatchKey }),
    },
  });
}

/** A minimal scanner over one group of literal forms, used by kit tests. */
export function literalScanner(
  family: "spelling" | "typography" | "units",
  groupKey: string,
  forms: readonly (readonly [formId: string, surface: string])[],
) {
  const pattern = new RegExp(
    forms
      .map(([, surface]) => surface.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .sort((left, right) => right.length - left.length)
      .join("|"),
    "gu",
  );
  const formBySurface = new Map(forms.map(([formId, surface]) => [surface, formId]));
  return {
    family,
    scan(
      text: string,
      emit: (groupKey: string, formId: string, start: number, end: number) => void,
    ) {
      [...text.matchAll(pattern)].forEach((match) => {
        const start = match.index;
        if (start === undefined) return;
        const surface = match[0];
        const formId = formBySurface.get(surface);
        if (formId === undefined) return;
        emit(groupKey, formId, start, start + surface.length);
      });
    },
  };
}
