import { describe, expect, it, vi } from "vitest";
import { acquireAnalysisContext } from "../../../src/word/analysisAcquisition";
import { buildCoverage } from "../../../src/analysis/coverage";
import { createEmptyProfile } from "../../../src/core/domain/StyleProfile";
import {
  createGovernanceProfile,
  GovernanceProfileSchema,
  type GovernanceProfile,
} from "../../../src/core/domain/GovernanceProfile";
import type { AnalysisCapabilities } from "../../../src/analysis/analysisContext";

function policyWith(
  overrides: Partial<GovernanceProfile["protection"]>,
  profile = createEmptyProfile("Test"),
): GovernanceProfile {
  const base = createGovernanceProfile(profile);
  return GovernanceProfileSchema.parse({
    ...base,
    protection: { ...base.protection, ...overrides },
  });
}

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

function officeFor(text: string, paragraphCount = 2) {
  const paragraphs = Array.from({ length: paragraphCount }, (_, index) => ({
    text: index === 0 ? text : `Paragraph ${index}`,
    style: "Normal",
    uniqueLocalId: `paragraph-${index}`,
    load: vi.fn(),
  }));
  const body = {
    text,
    load: vi.fn(),
    paragraphs: { load: vi.fn(), items: paragraphs },
  };
  const context = {
    document: {
      id: "doc-1",
      body,
      styles: { load: vi.fn(), items: [] },
    },
    sync: vi.fn(),
  };
  const wordRun = vi.fn((callback: (value: typeof context) => Promise<unknown>) =>
    callback(context),
  );
  (globalThis as { Word?: unknown }).Word = { run: wordRun };
  return { context, wordRun, body, paragraphs };
}

describe("analysis context acquisition", () => {
  it("acquires complete identity, text, nodes, formatting, and diagnostics in one pass", async () => {
    const { wordRun, body, paragraphs } = officeFor("hello world");
    const context = await acquireAnalysisContext({
      profile: createEmptyProfile("Test"),
      capabilities: CAPABILITIES,
    });

    expect(wordRun).toHaveBeenCalledTimes(1);
    expect(context.identity.fullText).toBe("hello world");
    expect(context.text).toBe("hello world");
    expect(context.nodes).toHaveLength(3);
    expect(context.formatting.paragraphs).toHaveLength(2);
    expect(context.acquisition).toMatchObject({
      acquisitionReadCount: 1,
      fullBodyReadCount: 1,
      analyzedCharacterCount: 11,
      completeDocumentCharacterCount: 11,
      incremental: false,
    });
    expect(body.load).toHaveBeenCalledTimes(1);
    // The list request carries the properties, so no paragraph is asked for again.
    expect(body.paragraphs.load).toHaveBeenCalledTimes(1);
    expect(body.paragraphs.load).toHaveBeenCalledWith(
      expect.arrayContaining(["items/text", "items/style", "items/alignment"]),
    );
    expect(paragraphs.every((paragraph) => paragraph.load.mock.calls.length === 0)).toBe(true);
  });

  it("normalizes PascalCase alignment and leaves paragraph provenance unknown", async () => {
    const { paragraphs } = officeFor("hello world", 1);
    Object.assign(paragraphs[0] ?? {}, { alignment: "Centered" });

    const context = await acquireAnalysisContext({
      profile: createEmptyProfile("Test"),
      capabilities: CAPABILITIES,
    });

    expect(context.formatting.paragraphs[0]).toMatchObject({
      alignment: "center",
      provenance: {
        alignment: "unknown",
        lineSpacing: "unknown",
        spaceAfter: "unknown",
        spaceBefore: "unknown",
        listLevel: "unknown",
      },
    });
  });

  it("does not perform a duplicate full-body read for a large synthetic input", async () => {
    const text = Array.from({ length: 50_000 }, (_, index) =>
      index % 2 === 0 ? "word " : "term ",
    ).join("");
    const { body, wordRun } = officeFor(text, 1);
    const context = await acquireAnalysisContext({
      profile: createEmptyProfile("Large"),
      capabilities: CAPABILITIES,
      maxChars: 50_000,
    });

    expect(context.acquisition.fullBodyReadCount).toBe(1);
    expect(context.acquisition.completeDocumentCharacterCount).toBe(text.length);
    expect(context.identity.analysisTruncated).toBe(true);
    expect(body.load).toHaveBeenCalledTimes(1);
    expect(wordRun).toHaveBeenCalledTimes(1);
  });

  it("keeps a paragraph with a quotation in the review, whatever the policy", async () => {
    officeFor('He said "hello"', 1);
    const profile = createEmptyProfile("Test");
    const protectedContext = await acquireAnalysisContext({
      profile,
      capabilities: CAPABILITIES,
      policy: policyWith({ protectQuotedText: true }, profile),
    });
    const allowedContext = await acquireAnalysisContext({
      profile,
      capabilities: CAPABILITIES,
      policy: policyWith({ protectQuotedText: false }, profile),
    });
    const paragraph = (context: typeof protectedContext) =>
      context.nodes.find((node) => node.type === "paragraph");

    [protectedContext, allowedContext].forEach((context) => {
      expect(paragraph(context)).toMatchObject({ editable: true, includedInGovernance: true });
      expect(paragraph(context)?.protectionReason).toBeUndefined();
    });
  });

  it("follows the policy for captions while keeping read-only host ranges protected", async () => {
    const { paragraphs } = officeFor("Figure 1", 1);
    Object.assign(paragraphs[0] ?? {}, { style: "Caption" });
    const profile = createEmptyProfile("Test");
    const protectedContext = await acquireAnalysisContext({
      profile,
      capabilities: CAPABILITIES,
      policy: policyWith({ protectCaptions: true }, profile),
    });
    const allowedContext = await acquireAnalysisContext({
      profile,
      capabilities: CAPABILITIES,
      policy: policyWith({ protectCaptions: false }, profile),
    });
    const paragraph = (context: typeof protectedContext) =>
      context.nodes.find((node) => node.type === "paragraph");

    expect(paragraph(protectedContext)).toMatchObject({
      editable: false,
      includedInGovernance: false,
      protectionReason: "caption",
    });
    expect(paragraph(allowedContext)).toMatchObject({
      editable: true,
      includedInGovernance: true,
    });
  });
});

describe("authoritative coverage accounting", () => {
  it("reports examined, excluded, unsupported, and changed counts separately", () => {
    const nodes = [
      {
        nodeId: "body",
        type: "body" as const,
        // Text on the in-scope node, so this case tests the excluded paragraph
        // rather than the separate "nothing was acquired" condition.
        text: "Hello",
        sourcePath: "body",
        editable: true,
        includedInGovernance: true,
        includedInAIReview: true,
      },
      {
        nodeId: "paragraph",
        type: "paragraph" as const,
        text: "Hello",
        sourcePath: "body/paragraph/0",
        editable: false,
        includedInGovernance: false,
        includedInAIReview: false,
        protectionReason: "protected",
      },
    ];
    const coverage = buildCoverage({
      nodes,
      acquisition: {
        runId: "analysis-context-test",
        acquisitionReadCount: 1,
        syncCount: 1,
        analyzedCharacterCount: 5,
        completeDocumentCharacterCount: 5,
        fullBodyReadCount: 1,
        paragraphCollectionRead: true,
        structuralCoverage: "partial",
        unsupported: ["tables"],
        notAttempted: [],
        incremental: false,
        incrementalReason: "none",
      },
      plannedChangeCount: 1,
      appliedChangeCount: 0,
      changedNodeIds: ["body"],
      changedCharacterCount: 5,
      // Opt-in: a caller that genuinely needs a paragraph in scope. Without it
      // the report is complete, because the only paragraph is protected and the
      // body is readable — which is a different question from this one.
      requiredNodeTypes: ["paragraph"],
    });

    expect(coverage.examinedNodeIds).toEqual(["body"]);
    expect(coverage.excluded).toEqual([{ reason: "protected", locations: ["body/paragraph/0"] }]);
    expect(coverage.unsupported).toEqual(["tables"]);
    expect(coverage.plannedChangeCount).toBe(1);
    expect(coverage.appliedChangeCount).toBe(0);
    expect(coverage.changedNodeIds).toEqual(["body"]);
    // The only paragraph node is excluded from governance, so it stays visible
    // in `excluded` but cannot satisfy the required in-scope node type.
    expect(coverage.unprocessed).toEqual(["Required in-scope node type inaccessible: paragraph"]);
    expect(coverage.complete).toBe(false);
  });
});
