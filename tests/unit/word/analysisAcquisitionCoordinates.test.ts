/**
 * Coordinate-space consistency for analysis acquisition.
 *
 * Detection reads the accept-all view (`getReviewedText("Current")`), which
 * omits tracked deletions. Word range APIs (`Paragraph.getRange("Whole")`,
 * `Range.set`) count the raw body text, which keeps them. Node source ranges
 * must stay in the analysis view so protected-span and apply-time overlap
 * checks compare like with like; raw offsets travel alongside only for the
 * Word APIs that need them.
 */

import { describe, expect, it, vi } from "vitest";
import { v4 as uuidv4 } from "uuid";
import {
  __resetPageSetupRefusal,
  __resetRefusedCapabilities,
  acquireAnalysisContext,
} from "../../../src/word/analysisAcquisition";
import { getStructuredSnapshot } from "../../../src/word/documentReader";
import { validatePlanBeforeApply } from "../../../src/word/revisionAdapter";
import { runDeterministicReview } from "../../../src/analysis/deterministic/deterministicReviewEngine";
import type { AnalysisCapabilities } from "../../../src/analysis/analysisContext";
import { ChangeSchema } from "../../../src/core/domain/Change";
import { REVIEW_PROFILE } from "../../fixtures/deterministicReview";
import { createTestPlan } from "../../fixtures/changePlans";

const OFF_CAPABILITIES: AnalysisCapabilities = {
  supportsInsertText: false,
  supportsReplaceText: false,
  supportsInsertParagraph: false,
  supportsInsertBreak: false,
  supportsStyles: false,
  supportsParagraphFormat: false,
  supportsCharacterFormat: false,
  supportsResetCharacterFormatting: false,
  supportsListLevel: false,
  supportsRevisions: false,
  supportsSelection: false,
  supportsRangedReplacement: false,
  supportsParagraphResolution: false,
  supportsHighlight: false,
  supportsContextMenuApi: false,
  supportsTables: false,
  supportsHeadersFooters: false,
  supportsSections: false,
  hostName: "Word",
  hostVersion: "16",
};

const DELETED_PREFIX = "DELETED ";
const REVIEWED = 'He said "leave it alone" -- late.';
const RAW = `${DELETED_PREFIX}${REVIEWED}`;
const RAW_WITH_INTERNAL_DELETION = REVIEWED.replace("said", "saaid");

function installTrackedDeletionHost(
  options: {
    includeRequestRequirements?: boolean;
    rawText?: string;
    servedRange?: { start: number; end: number };
  } = {},
): { getRange: ReturnType<typeof vi.fn> } {
  const rawText = options.rawText ?? RAW;
  const servedRange = options.servedRange ?? {
    start: DELETED_PREFIX.length,
    end: RAW.length,
  };
  const getRange = vi.fn(() => ({
    load: vi.fn(),
    start: servedRange.start,
    end: servedRange.end,
  }));
  const paragraph = {
    text: REVIEWED,
    uniqueLocalId: "p-1",
    load: vi.fn(),
    getRange,
  };
  const body = {
    get text() {
      return rawText;
    },
    load: vi.fn(),
    paragraphs: { load: vi.fn(), items: [paragraph] },
    getReviewedText: vi.fn(() => ({
      value: REVIEWED,
      load: vi.fn(),
    })),
  };
  const context: Record<string, unknown> = {
    document: {
      id: "doc-1",
      body,
      paragraphs: body.paragraphs,
    },
    requirements: { isSetSupported: () => true },
    sync: vi.fn(async () => undefined),
  };
  if (options.includeRequestRequirements === false) {
    delete context.requirements;
  }
  (globalThis as { Word?: unknown }).Word = {
    run: <T>(func: (context: unknown) => Promise<T>): Promise<T> => func(context),
    BreakType: { NextParagraph: 0, LineBreak: 1, PageBreak: 2 },
    InsertLocation: { Before: 0, After: 1, Start: 2, End: 3 },
  };
  return { getRange };
}

function installGlobalRequirements(supported: boolean): () => void {
  const previousOffice = (globalThis as { Office?: unknown }).Office;
  const office = (
    previousOffice !== null && typeof previousOffice === "object" ? previousOffice : {}
  ) as Record<string, unknown>;
  (globalThis as { Office?: unknown }).Office = {
    ...office,
    context: {
      requirements: {
        isSetSupported: (set: string, version: string) =>
          set === "WordApiDesktop" && version === "1.4" && supported,
      },
    },
  };
  return () => {
    (globalThis as { Office?: unknown }).Office = previousOffice;
  };
}

describe("analysis acquisition coordinate spaces", () => {
  it("stores analysis-view node ranges and raw offsets alongside", async () => {
    __resetRefusedCapabilities();
    __resetPageSetupRefusal();
    installTrackedDeletionHost();

    const context = await acquireAnalysisContext({
      profile: REVIEW_PROFILE,
      capabilities: OFF_CAPABILITIES,
    });
    const paragraphNode = context.snapshot.nodes.find((node) => node.type === "paragraph");

    expect(paragraphNode?.sourceRange).toMatchObject({
      startOffset: 0,
      endOffset: REVIEWED.length,
      rawStartOffset: DELETED_PREFIX.length,
      rawEndOffset: RAW.length,
    });
  });

  it("keeps findings beside a quotation after a tracked deletion", async () => {
    __resetRefusedCapabilities();
    __resetPageSetupRefusal();
    installTrackedDeletionHost();

    const context = await acquireAnalysisContext({
      profile: REVIEW_PROFILE,
      capabilities: OFF_CAPABILITIES,
    });
    const paragraphNode = context.snapshot.nodes.find((node) => node.type === "paragraph");
    expect(paragraphNode?.includedInGovernance).toBe(true);

    const report = await runDeterministicReview({ context });

    // The marks and the double hyphen are the author's; the quoted words are not.
    const found = report.findings.map((finding) =>
      REVIEWED.slice(finding.range.start, finding.range.end),
    );
    expect(found.filter((text) => text === '"')).toHaveLength(2);
    expect(found.some((text) => text.includes("--"))).toBe(true);
    const words = REVIEWED.indexOf("leave");
    expect(
      report.findings.filter(({ range }) => range.start >= words && range.end <= words + 14),
    ).toEqual([]);
  });

  it("refuses a change whose analysis-view range is inside the quotation", async () => {
    __resetRefusedCapabilities();
    __resetPageSetupRefusal();
    installTrackedDeletionHost();

    const context = await acquireAnalysisContext({
      profile: REVIEW_PROFILE,
      capabilities: OFF_CAPABILITIES,
    });
    const change = ChangeSchema.parse({
      id: uuidv4(),
      type: "replaceText",
      range: { start: 9, end: 14, unit: "character" },
      payload: { text: "let" },
      rationale: "test coordinate overlap",
      reversible: true,
      source: "deterministic",
      risk: "none",
      approvalRequired: false,
      approvalState: "notRequired",
      dependsOn: [],
    });
    const plan = createTestPlan("hash1", "doc-1", [change], REVIEWED);

    const problems = validatePlanBeforeApply(plan, false, context.snapshot.nodes);

    expect(problems.some((problem) => problem.includes("targets protected range"))).toBe(true);
  });

  it("keeps the structured reader's snapshot coherent with raw range offsets", async () => {
    installTrackedDeletionHost();

    const snapshot = await getStructuredSnapshot();
    const paragraphNode = snapshot.nodes.find((node) => node.type === "paragraph");

    expect(paragraphNode?.sourceRange).toMatchObject({
      startOffset: 0,
      endOffset: REVIEWED.length,
      rawStartOffset: DELETED_PREFIX.length,
      rawEndOffset: RAW.length,
    });
  });

  it("uses global Office.context.requirements for acquisition offsets when request context omits requirements", async () => {
    __resetRefusedCapabilities();
    __resetPageSetupRefusal();
    /*
     * The internal tracked deletion makes the served range distinct from the
     * indexOf fallback: getRange end is one character past the reviewed text,
     * while the fallback would stop at reviewed length. A request-context-only
     * gate would take the fallback path and fail these offsets.
     */
    const host = installTrackedDeletionHost({
      includeRequestRequirements: false,
      rawText: RAW_WITH_INTERNAL_DELETION,
      servedRange: { start: 0, end: RAW_WITH_INTERNAL_DELETION.length },
    });
    const restore = installGlobalRequirements(true);
    try {
      const context = await acquireAnalysisContext({
        profile: REVIEW_PROFILE,
        capabilities: OFF_CAPABILITIES,
      });
      const paragraphNode = context.snapshot.nodes.find((node) => node.type === "paragraph");

      expect(host.getRange).toHaveBeenCalledWith("Whole");
      expect(paragraphNode?.sourceRange).toMatchObject({
        startOffset: 0,
        endOffset: REVIEWED.length,
        rawStartOffset: 0,
        rawEndOffset: RAW_WITH_INTERNAL_DELETION.length,
      });
    } finally {
      restore();
    }
  });

  it("uses global Office.context.requirements for structured reader offsets when request context omits requirements", async () => {
    const host = installTrackedDeletionHost({
      includeRequestRequirements: false,
      rawText: RAW_WITH_INTERNAL_DELETION,
      servedRange: { start: 0, end: RAW_WITH_INTERNAL_DELETION.length },
    });
    const restore = installGlobalRequirements(true);
    try {
      const snapshot = await getStructuredSnapshot();
      const paragraphNode = snapshot.nodes.find((node) => node.type === "paragraph");

      expect(host.getRange).toHaveBeenCalledWith("Whole");
      expect(paragraphNode?.sourceRange).toMatchObject({
        startOffset: 0,
        endOffset: REVIEWED.length,
        rawStartOffset: 0,
        rawEndOffset: RAW_WITH_INTERNAL_DELETION.length,
      });
    } finally {
      restore();
    }
  });
});
