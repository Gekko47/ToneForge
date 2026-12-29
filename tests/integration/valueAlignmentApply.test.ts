// @vitest-environment jsdom
/**
 * "Make this match", end to end (Batch 51): propose from the text, then one
 * change through the sole mutation path. The host double follows
 * `semanticReviewApply.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGovernanceProfile } from "../../src/core/domain/GovernanceProfile";
import { createEmptyProfile } from "../../src/core/domain/StyleProfile";
import { hashDocument } from "../../src/word/documentReader";
import type { WordCapabilities } from "../../src/word/capabilityProbe";
import type { ConsistencyIssue } from "../../src/analysis/consistency/contracts/report";
import { valueAlignment } from "../../src/analysis/consistency/alignment/valueAlignment";

const KEPT = "The works took 14 weeks.";
const OTHER = "The summary says the works took 12 weeks.";
const ORIGINAL = `${KEPT} ${OTHER}`;

const CAPABILITIES: WordCapabilities = {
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
  supportsRibbonUpdate: true,
  supportsTrackedChangeInspection: true,
  hostName: "Word",
  hostVersion: "16.0",
};

/** The mutable document the host double serves. */
let documentText = ORIGINAL;
/** Offsets the last `body.getRange("Whole")` was narrowed to. */
let appliedRange: { start: number; end: number } | null = null;
/** Whether the paragraph the snapshot reports is protected. */
let paragraphProtected = false;
/**
 * The trailing paragraph mark the host appends to `Paragraph.text`.
 *
 * Word's paragraph text ends in `\r` (or `\u0007` in a table cell) while a
 * selection's text normally does not, so the default host shape carries one.
 * The tests that do not care leave it empty; the one that pins the whole-
 * paragraph precondition sets it, because a mock that omits the mark is exactly
 * why the suite stayed green while a real Word refused every apply.
 */
let paragraphMark = "";
/** Whether the mocked host exposes the accept-all readback view. */
let readbackReviewed = true;

const ranged = vi.hoisted(() => ({ supported: true }));

vi.mock("../../src/word/rangeResolution", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, supportsRangedReplacement: vi.fn(async () => ranged.supported) };
});

vi.mock("../../src/word/capabilityProbe", async (importOriginal) => {
  // Only the probe is replaced; `setStage01Passed` still has to be the real one,
  // because the test uses it. Typed as a plain record rather than with an
  // `import()` annotation, which the lint rules forbid.
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, probeWordCapabilities: vi.fn(async () => CAPABILITIES) };
});

vi.mock("../../src/word/documentReader", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  const structured = () => {
    const nodeId = "word-paragraph-p-1";
    return {
      documentId: "doc-1",
      versionToken: `2026-10-01T09:00:00.000Z:${hashDocument(documentText)}`,
      contentHash: hashDocument(documentText),
      structuralHash: "structural",
      capturedAt: "2026-10-01T09:00:00.000Z",
      fullText: documentText,
      analysisText: documentText,
      analysisStart: 0,
      analysisEnd: documentText.length,
      analysisTruncated: false,
      acquisition: {
        paragraphsFromWordCollection: true,
        structuralCoverage: "partial" as const,
        unsupported: [],
      },
      nodes: [
        {
          nodeId,
          type: "paragraph" as const,
          text: documentText,
          sourcePath: "body/paragraph/0",
          sourceRange: {
            nodeId,
            paragraphIndex: 0,
            structuralPath: "body/paragraph/0",
            startOffset: 0,
            endOffset: documentText.length,
            rawStartOffset: 0,
            rawEndOffset: documentText.length,
          },
          editable: !paragraphProtected,
          includedInGovernance: true,
          includedInAIReview: true,
        },
      ],
    };
  };
  return {
    ...actual,
    getStructuredSnapshot: vi.fn(async () => ({
      ...structured(),
      rawText: documentText,
      reviewed: readbackReviewed,
    })),
    getDocumentSnapshot: vi.fn(async () => ({
      id: "doc-1",
      text: documentText,
      fullText: documentText,
      rawText: documentText,
      reviewed: readbackReviewed,
      fullDocumentHash: hashDocument(documentText),
      hash: hashDocument(documentText),
      paragraphs: [documentText],
      sentences: [documentText],
      wordCount: documentText.split(/\s+/).length,
      capturedAt: "2026-10-01T09:00:00.000Z",
    })),
  };
});

/**
 * A range double that performs the replacement the adapter asked for.
 *
 * `whole` models `Paragraph.getRange("Whole")`: it replaces the paragraph's text
 * rather than the offsets `set` was last given, which is how the real API behaves
 * and why the paragraph path needs no `Range.set` at all.
 */
function makeRange(whole = false) {
  const range = {
    get start() {
      return whole ? 0 : (appliedRange?.start ?? 0);
    },
    get end() {
      return whole ? documentText.length : (appliedRange?.end ?? 0);
    },
    get text() {
      if (whole) return documentText;
      return documentText.slice(appliedRange?.start ?? 0, appliedRange?.end ?? 0);
    },
    insertText: vi.fn((text: string) => {
      const start = whole ? 0 : (appliedRange?.start ?? 0);
      const end = whole ? documentText.length : (appliedRange?.end ?? 0);
      documentText = `${documentText.slice(0, start)}${text}${documentText.slice(end)}`;
      return range;
    }),
    insertBreak: vi.fn(),
    insertParagraph: vi.fn(() => ({ format: {}, load: vi.fn() })),
    paragraphs: { load: vi.fn(), items: [] },
    font: { name: "", size: 0, color: "", load: vi.fn(), set: vi.fn(), reset: vi.fn() },
    paragraphFormat: { set: vi.fn() },
    listFormat: { set: vi.fn() },
    style: "",
    set: vi.fn((properties: { start?: number; end?: number }) => {
      // `Range.set` names the last character of the span, not one past it.
      appliedRange = { start: properties.start ?? 0, end: (properties.end ?? 0) + 1 };
      return range;
    }),
    load: vi.fn(),
  };
  return range;
}

function installOffice(): void {
  const paragraphRange = makeRange(true);
  const paragraph = {
    get text() {
      return `${documentText}${paragraphMark}`;
    },
    uniqueLocalId: "p-1",
    style: "Normal",
    styleBuiltIn: "Normal",
    isListItem: false,
    load: vi.fn(),
    getRange: vi.fn(() => paragraphRange),
  };
  const document: Record<string, unknown> = {
    id: "doc-1",
    load: vi.fn(),
    changeTrackingMode: "Off",
    body: {
      get text() {
        return documentText;
      },
      load: vi.fn(),
      getRange: vi.fn(() => makeRange()),
      getTrackedChanges: vi.fn(() => ({ load: vi.fn(), items: [] })),
      paragraphs: { load: vi.fn(), items: [paragraph] },
    },
    getSelection: vi.fn(() => makeRange()),
    styles: { name: "", load: vi.fn(), items: [] },
  };
  const context = {
    document,
    host: { name: "Word", version: "16.0" },
    sync: vi.fn(),
  };
  const globals = globalThis as { Office?: unknown; Word?: unknown };
  globals.Office = {
    roamingSettings: { get: vi.fn(), set: vi.fn(), saveAsync: vi.fn() },
    InsertBreakBehavior: { Paragraph: 0, LineBreak: 1, PageBreak: 2 },
  };
  globals.Word = {
    run: <T>(func: (ctx: unknown) => Promise<T>): Promise<T> => func(context),
    BreakType: { NextParagraph: 0, LineBreak: 1, PageBreak: 2 },
    InsertLocation: { Before: 0, After: 1, Start: 2, End: 3 },
  };
}

/** The default policy, with quotation protection as given. */
function policy(protectQuotedText: boolean) {
  const base = createGovernanceProfile(createEmptyProfile("House"));
  return { ...base, protection: { ...base.protection, protectQuotedText } };
}

const issue: ConsistencyIssue = {
  checkId: "C2",
  fingerprint: "f",
  title: "t",
  detail: "d",
  severity: "warning",
  confidence: 0.9,
  actionable: true,
  nodeIds: ["a", "b"],
  evidence: { left: KEPT, right: OTHER, sectionLeft: "1", sectionRight: "5.2" },
  verification: { tier: "direct", confidence: "high", label: "found by direct comparison" },
};

const originalGlobals = {
  Office: (globalThis as { Office?: unknown }).Office,
  Word: (globalThis as { Word?: unknown }).Word,
};

describe("applying an aligned value", () => {
  beforeEach(async () => {
    documentText = ORIGINAL;
    ranged.supported = true;
    appliedRange = null;
    paragraphProtected = false;
    paragraphMark = "";
    readbackReviewed = true;
    window.localStorage.setItem("ToneForge.TrackedEditingEnabled", "true");
    installOffice();
    const { setStage01Passed } = await import("../../src/word/revisionAdapter");
    setStage01Passed(false);
  });

  afterEach(() => {
    window.localStorage.removeItem("ToneForge.TrackedEditingEnabled");
    (globalThis as { Office?: unknown }).Office = originalGlobals.Office;
    (globalThis as { Word?: unknown }).Word = originalGlobals.Word;
    vi.restoreAllMocks();
  });

  const proposal = () => {
    const made = valueAlignment({ issue, keep: "left", fullText: documentText });
    if (!made.ok) throw new Error(made.reason);
    return made;
  };

  it("changes only the value, in one change", async () => {
    const { applyValueAlignment } = await import("../../src/reformat/valueAlignmentApply");
    const made = proposal();
    expect(made.preview).toBe("12 weeks \u2192 14 weeks (5.2)");

    expect(await applyValueAlignment(made)).toEqual({ verified: true, refusal: null });
    expect(documentText).toBe(`${KEPT} The summary says the works took 14 weeks.`);
  });

  it("refuses, writing nothing, when the sentence is no longer there", async () => {
    const { applyValueAlignment, MOVED_REFUSAL } =
      await import("../../src/reformat/valueAlignmentApply");
    const made = proposal();
    documentText = `${KEPT} Rewritten.`;

    expect(await applyValueAlignment(made)).toEqual({ verified: false, refusal: MOVED_REFUSAL });
    expect(documentText).toBe(`${KEPT} Rewritten.`);
  });

  it("says so on a Word that cannot replace part of a paragraph", async () => {
    const { applyValueAlignment } = await import("../../src/reformat/valueAlignmentApply");
    ranged.supported = false;

    const outcome = await applyValueAlignment(proposal());

    expect(outcome.verified).toBe(false);
    expect(outcome.refusal).toContain("cannot replace part of a paragraph");
    expect(documentText).toBe(ORIGINAL);
  });

  it("refuses a protected passage", async () => {
    const { applyValueAlignment, PROTECTED_REFUSAL } =
      await import("../../src/reformat/valueAlignmentApply");
    const made = proposal();
    paragraphProtected = true;

    expect(await applyValueAlignment(made)).toEqual({
      verified: false,
      refusal: PROTECTED_REFUSAL,
    });
    expect(documentText).toBe(ORIGINAL);
  });

  it("changes a value beside a quotation, and inside it only when the policy allows", async () => {
    const { applyValueAlignment, QUOTED_REFUSAL } =
      await import("../../src/reformat/valueAlignmentApply");
    const inside = `${KEPT} \u201c${OTHER}\u201d`;
    documentText = inside;
    const made = proposal();
    const refused = { verified: false, refusal: QUOTED_REFUSAL };
    const written = { verified: true, refusal: null };

    expect(await applyValueAlignment(made)).toEqual(refused);
    expect(await applyValueAlignment(made, policy(true))).toEqual(refused);
    expect(documentText).toBe(inside);
    expect(await applyValueAlignment(made, policy(false))).toEqual(written);

    documentText = `${KEPT} \u201cFine.\u201d ${OTHER}`;
    expect(await applyValueAlignment(proposal(), policy(true))).toEqual(written);
  });
});
