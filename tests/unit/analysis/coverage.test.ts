import { describe, expect, it } from "vitest";
import { buildCoverage } from "../../../src/analysis/coverage";
import type { AcquisitionDiagnostics } from "../../../src/analysis/analysisContext";
import {
  CoverageReportSchema,
  DocumentNodeSchema,
} from "../../../src/core/domain/DocumentSnapshot";
import { v4 as uuidv4 } from "uuid";

function makeNode(
  type: string,
  text: string = "sample text",
  sourcePath: string = `body/${type}s/0`,
  includedInGovernance: boolean = true,
): ReturnType<typeof DocumentNodeSchema.parse> {
  return DocumentNodeSchema.parse({
    nodeId: uuidv4(),
    type: type as "paragraph",
    text,
    sourcePath,
    editable: true,
    includedInGovernance,
    includedInAIReview: includedInGovernance,
    ...(includedInGovernance ? {} : { protectionReason: "Protected text" }),
  });
}

function acquisition(overrides: Partial<AcquisitionDiagnostics> = {}): AcquisitionDiagnostics {
  return {
    runId: "coverage-test:hash",
    acquisitionReadCount: 1,
    syncCount: 2,
    analyzedCharacterCount: 20,
    completeDocumentCharacterCount: 20,
    fullBodyReadCount: 1,
    paragraphCollectionRead: true,
    structuralCoverage: "complete",
    unsupported: [],
    notAttempted: [],
    incremental: false,
    incrementalReason: "none",
    ...overrides,
  };
}

describe("buildCoverage", () => {
  it("counts nodes by type", () => {
    const nodes = [
      makeNode("paragraph", "Hello world"),
      makeNode("paragraph", "Second paragraph"),
      makeNode("heading", "Title"),
    ];
    const report = buildCoverage({ nodes });
    const paragraphCount = report.counts.find((c) => c.nodeType === "paragraph");
    const headingCount = report.counts.find((c) => c.nodeType === "heading");
    expect(paragraphCount?.count).toBe(2);
    expect(headingCount?.count).toBe(1);
  });

  it("computes processed character count", () => {
    const nodes = [makeNode("paragraph", "Hello"), makeNode("paragraph", "World")];
    const report = buildCoverage({ nodes });
    expect(report.processedCharacterCount).toBe(10);
  });

  it("reports complete when no exclusions", () => {
    const nodes = [makeNode("body"), makeNode("paragraph")];
    const report = buildCoverage({ nodes });
    expect(report.complete).toBe(true);
    expect(report.unprocessed).toEqual([]);
  });

  it("marks incomplete when a caller-required node type is missing", () => {
    // `requiredNodeTypes` is now opt-in. The check is still a real one when a
    // caller asks for a specific type; what is gone is the hardcoded default
    // that asked every document whether it happened to contain a paragraph.
    const nodes = [makeNode("textBox")];
    const report = buildCoverage({
      nodes,
      requiredNodeTypes: ["paragraph"],
    });
    expect(report.complete).toBe(false);
    expect(report.unprocessed).toContain("Required in-scope node type inaccessible: paragraph");
  });

  it("marks incomplete when no content was acquired at all", () => {
    // The one condition that genuinely means "we read nothing". A body node
    // with no text, and nothing else, is the shape of a failed acquisition.
    const report = buildCoverage({ nodes: [makeNode("body", "")] });
    expect(report.complete).toBe(false);
    expect(report.unprocessed).toContain("No document content was acquired");
  });

  it("handles empty nodes array", () => {
    const report = buildCoverage({ nodes: [] });
    expect(report.counts).toEqual([]);
    expect(report.processedCharacterCount).toBe(0);
    expect(report.complete).toBe(false);
    expect(report.unprocessed).toContain("No document content was acquired");
  });

  /*
   * Regression: a protection exclusion is not an acquisition failure.
   *
   * Apply was permanently unavailable and the banner said
   * `No in-scope document content was acquired` — on a document the pane was
   * visibly reading, because the findings list beside it was full.
   *
   * The chain: `analysisAcquisition` marks a paragraph
   * `includedInGovernance: false` when it contains a double-quoted span, so a
   * document that discusses quotations — a style guide, an editorial memo,
   * anything about typography — has every paragraph protected. The coverage
   * check asked for *in-scope* content, found none, and reported a processing
   * gap. `complete` is derived from `unprocessed` and it gates Apply, so a
   * deliberate policy setting denied the user the one action the product
   * exists to offer, while claiming a read that had plainly happened.
   *
   * The two states are genuinely different and stay distinguishable: a
   * document nothing was read from is still incomplete and still refused.
   */
  it("does not call a fully protected document an acquisition failure", () => {
    const nodes = [
      makeNode("body", ""),
      makeNode("paragraph", "Use an em dash, not a hyphen.", "body/paragraph/0", false),
      makeNode("paragraph", 'She said "quote me" and left.', "body/paragraph/1", false),
    ];
    const report = buildCoverage({ nodes });

    expect(report.unprocessed).toEqual([]);
    expect(report.complete).toBe(true);
    // Still reported, and still with its reason: the exclusions are visible in
    // the report rather than silently dropped to make the gate pass.
    expect(report.excluded).toHaveLength(2);
    expect(report.protectedOnly).toBe(true);
  });

  it("keeps the protected-only distinction off an ordinary document", () => {
    const nodes = [
      makeNode("body", ""),
      makeNode("paragraph", "An ordinary paragraph."),
      makeNode("paragraph", "A quoted one.", "body/paragraph/1", false),
    ];
    const report = buildCoverage({ nodes });

    expect(report.protectedOnly).toBe(false);
    expect(report.complete).toBe(true);
  });

  it("still refuses a document that was never read", () => {
    const report = buildCoverage({ nodes: [makeNode("body", "")] });
    expect(report.complete).toBe(false);
    // Distinguishable from the protected case, which is the whole point: one
    // means "we read nothing" and the other means "we read it and excluded it".
    expect(report.protectedOnly).toBe(false);
  });

  /*
   * Regression, from live Word.
   *
   * A document made entirely of list items produced
   * `Required in-scope node type inaccessible: paragraph/heading`, was marked
   * incomplete, and therefore could never be applied — even though ToneForge
   * had read it end to end and found real problems in it. `complete` drives the
   * Apply gate, so a check that misfires does not merely mislabel a report; it
   * denies the user the one action the product exists to offer.
   */
  it("reports a document of nothing but list items as complete", () => {
    const nodes = [
      makeNode("body", "Some document text", "body/0"),
      makeNode("listItem", "First item"),
      makeNode("listItem", "Second item"),
    ];
    const report = buildCoverage({
      nodes,
      acquisition: acquisition({
        structuralCoverage: "partial",
        unsupported: ["tables", "headers", "footers"],
        analyzedCharacterCount: 20,
        completeDocumentCharacterCount: 20,
      }),
    });

    expect(report.unprocessed).toEqual([]);
    expect(report.complete).toBe(true);
  });

  it("does not report declared unsupported containers as an incomplete analysis", () => {
    // Tables and headers being unsupported is a *fact about the host*, and it
    // is already visible in `unsupported`. It is not a processing gap, so it
    // must not withhold Apply from the parts of the document that were read.
    const nodes = [
      makeNode("body", "Some document text", "body/0"),
      makeNode("paragraph", "A readable paragraph"),
    ];
    const report = buildCoverage({
      nodes,
      acquisition: acquisition({
        structuralCoverage: "partial",
        unsupported: ["tables", "headers", "footers", "sections", "fields"],
        analyzedCharacterCount: 20,
        completeDocumentCharacterCount: 20,
      }),
    });

    expect(report.unsupported).toHaveLength(5);
    expect(report.complete).toBe(true);
  });

  it("keeps declared exclusions visible without making the requested scope incomplete", () => {
    const nodes = [makeNode("body"), makeNode("paragraph"), makeNode("caption")];
    const report = buildCoverage({
      nodes,
      exclusions: [{ reason: "captions excluded", nodeTypes: ["caption"] }],
      acquisition: acquisition({
        structuralCoverage: "partial",
        unsupported: ["tables", "headers", "footers"],
        analyzedCharacterCount: 22,
        completeDocumentCharacterCount: 22,
      }),
    });
    expect(report.excluded).toHaveLength(1);
    expect(report.excluded[0]!.reason).toBe("captions excluded");
    expect(report.excluded[0]!.locations).toContain("body/captions/0");
    expect(report.unsupported).toEqual(["tables", "headers", "footers"]);
    expect(report.complete).toBe(true);
  });

  it("marks an unexpectedly truncated analysis window incomplete", () => {
    const nodes = [makeNode("body"), makeNode("paragraph")];
    const report = buildCoverage({
      nodes,
      acquisition: acquisition({
        structuralCoverage: "partial",
        unsupported: ["tables"],
        analyzedCharacterCount: 5,
        completeDocumentCharacterCount: 50,
      }),
    });
    expect(report.complete).toBe(false);
    expect(report.unprocessed).toContain("Analysis window is shorter than the complete document");
  });

  it("does not count excluded nodes as a discovered required type", () => {
    const nodes = [
      makeNode("body", "hello", "body/0"),
      makeNode("paragraph", "protected", "body/paragraphs/0", false),
    ];
    const report = buildCoverage({
      nodes,
      requiredNodeTypes: ["paragraph"],
    });

    // A protected node is not a node governance can act on, so requiring one
    // and finding only the protected copy is a genuine gap. This is the case
    // the check was written for, and it is why the check stays available.
    expect(report.unprocessed).toContain("Required in-scope node type inaccessible: paragraph");
    expect(report.excluded.map((entry) => entry.reason)).toContain("Protected text");
  });

  it("generates a unique runId each call", () => {
    const nodes = [makeNode("paragraph")];
    const report1 = buildCoverage({ nodes });
    const report2 = buildCoverage({ nodes });
    expect(report1.runId).not.toBe(report2.runId);
  });

  /*
   * Regression: the coverage schema declared `incremental: z.literal(false)`
   * while `buildCoverage` set the field from its caller. A narrowed scan
   * therefore failed its own schema parse, and the observer surfaced that as a
   * failed scan — so the incremental path reported "could not scan" for every
   * document where it would have worked. The parse is asserted here, not just
   * the value, because the value alone passes with a schema that would still
   * reject it in production.
   */
  it("round-trips a narrowed report without claiming whole-document coverage", () => {
    // Shaped like the observer really builds it: the narrowed set *is* the node
    // list, and `examinedNodeIds` covers all of it. A narrowed run cannot speak
    // for the whole acquired document, so it must not satisfy completeness.
    const nodes = [makeNode("body", "Hello", "body/0"), makeNode("heading", "Title", "body/1")];
    const report = buildCoverage({
      nodes,
      acquisition: acquisition({
        structuralCoverage: "complete",
        unsupported: [],
        analyzedCharacterCount: 11,
        completeDocumentCharacterCount: 11,
      }),
      examinedNodeIds: nodes.map((node) => node.nodeId),
      incremental: true,
      incrementalReason: "Word reported 1 changed paragraph.",
    });

    const parsed = CoverageReportSchema.parse(report);
    expect(parsed.acquisition?.incremental).toBe(true);
    expect(parsed.acquisition?.incrementalReason).toBe("Word reported 1 changed paragraph.");
    expect(parsed.unprocessed).toContain("Word reported 1 changed paragraph.");
    expect(parsed.complete).toBe(false);
  });

  it("carries the acquisition diagnostics a caller supplies instead of fabricating them", () => {
    const nodes = [makeNode("body", "Hello", "body/0"), makeNode("paragraph", "Hello")];
    const report = buildCoverage({
      nodes,
      acquisition: {
        runId: "doc-1:hash-1",
        acquisitionReadCount: 3,
        syncCount: 7,
        analyzedCharacterCount: 5,
        completeDocumentCharacterCount: 9,
        fullBodyReadCount: 2,
        paragraphCollectionRead: false,
        structuralCoverage: "partial",
        unsupported: ["tables"],
        notAttempted: ["headers"],
        incremental: true,
        incrementalReason: "Word reported 1 changed paragraph.",
      },
    });

    expect(report.acquisition).toEqual({
      runId: "doc-1:hash-1",
      acquisitionReadCount: 3,
      syncCount: 7,
      analyzedCharacterCount: 5,
      completeDocumentCharacterCount: 9,
      fullBodyReadCount: 2,
      paragraphCollectionRead: false,
      incremental: true,
      incrementalReason: "Word reported 1 changed paragraph.",
    });
    expect(report.complete).toBe(false);
  });

  it("omits acquisition diagnostics when no acquisition was supplied", () => {
    const report = buildCoverage({ nodes: [makeNode("paragraph", "Hello")] });
    expect(report.acquisition).toBeUndefined();
  });

  it("filters unknown examined node ids out of the report", () => {
    const body = makeNode("body", "Hello", "body/0");
    const paragraph = makeNode("paragraph", "Hello");
    const report = buildCoverage({
      nodes: [body, paragraph],
      examinedNodeIds: [body.nodeId, paragraph.nodeId, paragraph.nodeId, "not-a-node"],
    });

    expect(report.examinedNodeIds).toEqual([body.nodeId, paragraph.nodeId]);
    expect(report.unprocessed).toEqual([]);
    expect(report.complete).toBe(true);
  });

  it("propagates deterministic blockers into the shared report completeness", () => {
    const nodes = [makeNode("body", "Hello", "body/0"), makeNode("paragraph", "Hello")];
    const report = buildCoverage({
      nodes,
      deterministicCoverage: {
        complete: false,
        blockers: [{ reason: "tables is required but could not be read in this Word host" }],
      },
    });

    expect(report.complete).toBe(false);
    expect(report.unprocessed).toContain(
      "tables is required but could not be read in this Word host",
    );
  });

  it("round-trips a full-scope report without an incremental claim", () => {
    const nodes = [makeNode("paragraph", "Hello")];
    const report = buildCoverage({
      nodes,
      acquisition: acquisition({
        structuralCoverage: "complete",
        unsupported: [],
        analyzedCharacterCount: 5,
        completeDocumentCharacterCount: 5,
      }),
    });

    const parsed = CoverageReportSchema.parse(report);
    expect(parsed.acquisition?.incremental).toBe(false);
  });
});
