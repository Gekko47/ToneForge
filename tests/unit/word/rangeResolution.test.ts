/**
 * Apply-time target resolution (plan P6, D11's three-step fallback).
 *
 * The rule under test is that a whole paragraph is written through a path every
 * Word host has, and a partial range is only attempted on a host that can do it.
 * Getting that wrong in either direction is visible: prefer the character path
 * unconditionally and Word on the web fails mid-write; refuse a whole paragraph
 * and a capability the user does have stops working.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PARTIAL_SELECTION_REFUSAL,
  resolveWholeParagraphIndex,
  supportsRangedReplacement,
} from "../../../src/word/rangeResolution";
import { createWordHost, installWordHost, type WordHost } from "../../helpers/wordHost";
import type { SemanticSelectionAnchor } from "../../../src/core/domain/SemanticReviewSession";
import type { DocumentNode } from "../../../src/core/domain/DocumentSnapshot";
import { hashText } from "../../../src/shared/utils/text";

function anchor(overrides: Partial<SemanticSelectionAnchor> = {}): SemanticSelectionAnchor {
  const selectedText = "The pour completed on 3 March 2026.";
  return {
    documentId: "doc-1",
    nodeIds: ["p-1"],
    startOffset: 0,
    endOffset: selectedText.length,
    selectedText,
    selectionHash: hashText(selectedText),
    capturedAt: "2026-10-01T09:00:00.000Z",
    ...overrides,
  };
}

function paragraphNode(
  paragraphIndex: number,
  startOffset: number,
  endOffset: number,
  uniqueLocalId: string,
): DocumentNode {
  return {
    nodeId: `word-paragraph-${uniqueLocalId}`,
    type: "paragraph",
    text: "x",
    sourcePath: `body/paragraph/${paragraphIndex}`,
    sourceRange: {
      nodeId: `word-paragraph-${uniqueLocalId}`,
      paragraphIndex,
      structuralPath: `body/paragraph/${paragraphIndex}`,
      startOffset,
      endOffset,
      rawStartOffset: startOffset,
      rawEndOffset: endOffset,
    },
    editable: true,
    includedInGovernance: true,
    includedInAIReview: true,
  } as DocumentNode;
}

const SAMPLE = anchor();
const NODES = [
  paragraphNode(0, 0, SAMPLE.endOffset, "p-1"),
  paragraphNode(1, SAMPLE.endOffset, SAMPLE.endOffset + 20, "p-2"),
];

describe("resolveWholeParagraphIndex", () => {
  it("resolves the paragraph whose span is exactly the selection", () => {
    expect(resolveWholeParagraphIndex(SAMPLE, NODES)).toBe(0);
  });

  it("resolves by offsets alone when the host named no paragraph", () => {
    expect(resolveWholeParagraphIndex(anchor({ nodeIds: [] }), NODES)).toBe(0);
  });

  it("refuses a partial selection, because part of a paragraph is not a paragraph", () => {
    expect(resolveWholeParagraphIndex(anchor({ endOffset: 12 }), NODES)).toBeNull();
  });

  it("refuses a partial selection even where the offsets are unusable", () => {
    /*
     * A negative offset is what `selectionScope` reports when the host did not
     * serve WordApiDesktop 1.4, and it is the one case where the ids stand in.
     * Here they must still not: the paragraph they name is not the text the
     * anchor holds.
     */
    const partial = anchor({ nodeIds: [], startOffset: -1, endOffset: -1 });
    expect(resolveWholeParagraphIndex(partial, NODES)).toBeNull();
  });

  it("resolves by node id when the host served no offsets", () => {
    // The whole-paragraph case on a host without WordApiDesktop 1.4: the offsets
    // are absent, and identity is the only claim the capture could make.
    const withoutOffsets = anchor({ startOffset: -1, endOffset: -1 });
    expect(resolveWholeParagraphIndex(withoutOffsets, NODES)).toBe(0);
  });

  it("refuses a multi-paragraph selection", () => {
    expect(
      resolveWholeParagraphIndex(anchor({ endOffset: SAMPLE.endOffset + 20 }), NODES),
    ).toBeNull();
  });

  it("refuses when the named paragraph is not the one at those offsets", () => {
    // The user pointed at paragraph 2 while the offsets still describe paragraph
    // 1. Substituting would write to a paragraph they did not select.
    expect(resolveWholeParagraphIndex(anchor({ nodeIds: ["p-2"] }), NODES)).toBeNull();
  });

  it("refuses when two nodes claim the same span rather than picking one", () => {
    const ambiguous = [paragraphNode(0, 0, SAMPLE.endOffset, "p-1"), ...NODES];

    expect(resolveWholeParagraphIndex(SAMPLE, ambiguous)).toBeNull();
  });

  it("refuses when the snapshot has no paragraph nodes at all", () => {
    expect(resolveWholeParagraphIndex(SAMPLE, [])).toBeNull();
  });

  it("refuses when a node has only analysis offsets, never comparing raw anchor offsets to them", () => {
    const analysisOnly: DocumentNode = {
      nodeId: "word-paragraph-p-1",
      type: "paragraph",
      text: "x",
      sourcePath: "body/paragraph/0",
      sourceRange: {
        nodeId: "word-paragraph-p-1",
        paragraphIndex: 0,
        structuralPath: "body/paragraph/0",
        startOffset: 0,
        endOffset: SAMPLE.endOffset,
      },
      editable: true,
      includedInGovernance: true,
      includedInAIReview: true,
    };

    expect(resolveWholeParagraphIndex(SAMPLE, [analysisOnly])).toBeNull();
  });
});

describe("supportsRangedReplacement", () => {
  let restoreHost: (() => void) | undefined;

  beforeEach(() => {
    restoreHost = installWordHost(hostServingRequirementSet("WordApiDesktop", "1.4", true));
  });

  afterEach(() => {
    restoreHost?.();
    restoreHost = undefined;
    vi.restoreAllMocks();
  });

  it("reports true for a host that serves WordApiDesktop 1.4", async () => {
    await expect(supportsRangedReplacement()).resolves.toBe(true);
  });

  it("reports true when the request context omits requirements and global Office.context.requirements answers true", async () => {
    restoreHost?.();
    restoreHost = installWordHost(hostWithGlobalRequirementSet(true));

    await expect(supportsRangedReplacement()).resolves.toBe(true);
  });

  it("reports false when the request context omits requirements and the global requirement set answers false", async () => {
    restoreHost?.();
    restoreHost = installWordHost(hostWithGlobalRequirementSet(false));

    await expect(supportsRangedReplacement()).resolves.toBe(false);
  });

  it("reports false when neither the request context nor global Office.context answers", async () => {
    restoreHost?.();
    restoreHost = installWordHost(
      createWordHost({
        context: {
          host: { name: "Word", version: "16.0" },
          document: {
            selection: { text: "" },
            getSelection: function (this: HostSelectionContainer) {
              return this.selection;
            },
            body: { text: "" },
          },
        },
      }),
    );

    await expect(supportsRangedReplacement()).resolves.toBe(false);
  });

  it("reports false for a host without WordApiDesktop 1.4, which is Word on the web", async () => {
    restoreHost?.();
    restoreHost = installWordHost(hostServingRequirementSet("WordApiDesktop", "1.4", false));

    await expect(supportsRangedReplacement()).resolves.toBe(false);
  });

  it("reports false when the host exposes Range.set but does not serve the set", async () => {
    /*
     * The reason this asks the requirement set rather than the object model. A
     * desktop build exposes `Range.set` regardless of whether 1.4 is in its
     * requirement set, so a method probe answers "yes" and the write then fails.
     */
    restoreHost?.();
    restoreHost = installWordHost(
      hostServingRequirementSet("WordApiDesktop", "1.4", false, { set: vi.fn() }),
    );

    await expect(supportsRangedReplacement()).resolves.toBe(false);
  });

  it("reports false rather than throwing when Word is unreachable", async () => {
    delete (globalThis as { Word?: unknown }).Word;

    await expect(supportsRangedReplacement()).resolves.toBe(false);
  });

  it("names a remedy the user can act on, because selecting a whole paragraph works everywhere", () => {
    expect(PARTIAL_SELECTION_REFUSAL).toMatch(/whole paragraph/i);
    expect(PARTIAL_SELECTION_REFUSAL).toMatch(/nothing has been changed/i);
  });
});

function hostServingRequirementSet(
  requirementSet: string,
  version: string,
  supported: boolean,
  selectionOverrides: Record<string, unknown> = {},
): WordHost {
  return createWordHost({
    context: {
      host: { name: "Word", version: "16.0" },
      document: {
        selection: { text: "", ...selectionOverrides },
        getSelection: function (this: HostSelectionContainer) {
          return this.selection;
        },
        body: { text: "" },
      },
      requirements: {
        isSetSupported: vi.fn(
          (set: string, asked: string) => set === requirementSet && asked === version && supported,
        ),
      },
    },
  });
}

function hostWithGlobalRequirementSet(supported: boolean): WordHost {
  return createWordHost({
    context: {
      host: { name: "Word", version: "16.0" },
      document: {
        selection: { text: "" },
        getSelection: function (this: HostSelectionContainer) {
          return this.selection;
        },
        body: { text: "" },
      },
    },
    office: {
      context: {
        requirements: {
          isSetSupported: vi.fn(
            (set: string, asked: string) =>
              set === "WordApiDesktop" && asked === "1.4" && supported,
          ),
        },
      },
    },
  });
}

type HostSelectionContainer = { selection: unknown };
