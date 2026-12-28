import { describe, expect, it } from "vitest";
import { buildStructure } from "../../../../src/analysis/structure/buildStructure";
import { hashText } from "../../../../src/shared/utils/text";
import { makeStructureFixture } from "../../../helpers/structureFixture";

describe("shared document structure", () => {
  it("builds heading hierarchy with preamble, paths and parent ids", () => {
    const fixture = makeStructureFixture([
      { nodeId: "pre", type: "paragraph", text: "Opening." },
      { nodeId: "h1", type: "heading", styleName: "Heading 1", text: "Report" },
      { nodeId: "p1", type: "paragraph", text: "Intro." },
      { nodeId: "h2", type: "heading", styleName: "Heading 2", text: "Delay" },
      { nodeId: "p2", type: "paragraph", text: "Delay text." },
      { nodeId: "h3", type: "heading", styleName: "Heading 3", text: "Analysis" },
      { nodeId: "p3", type: "paragraph", text: "Deep text." },
      { nodeId: "h4", type: "heading", styleName: "Heading 1", text: "Conclusion" },
      { nodeId: "p4", type: "paragraph", text: "End." },
    ]);
    const structure = buildStructure(fixture);
    expect(structure.unmappableNodeIds).toEqual([]);
    expect(structure.sections.map((section) => section.title)).toEqual([
      "Preamble",
      "Report",
      "Delay",
      "Analysis",
      "Conclusion",
    ]);
    expect(structure.sections.map((section) => section.level)).toEqual([0, 1, 2, 3, 1]);
    expect(structure.sections.map((section) => section.path)).toEqual([
      [],
      [],
      ["Report"],
      ["Report", "Delay"],
      [],
    ]);
    const byTitle = new Map(structure.sections.map((section) => [section.title, section]));
    expect(byTitle.get("Preamble")?.parentId).toBeNull();
    expect(byTitle.get("Report")?.parentId).toBeNull();
    expect(byTitle.get("Delay")?.parentId).toBe(byTitle.get("Report")?.id);
    expect(byTitle.get("Analysis")?.parentId).toBe(byTitle.get("Delay")?.id);
    expect(byTitle.get("Conclusion")?.parentId).toBeNull();
    expect(byTitle.get("Preamble")?.blockIds).toEqual(["pre"]);
    expect(byTitle.get("Report")?.blockIds).toEqual(["h1", "p1"]);
    expect(byTitle.get("Delay")?.blockIds).toEqual(["h2", "p2"]);
    expect(byTitle.get("Analysis")?.blockIds).toEqual(["h3", "p3"]);
    expect(byTitle.get("Conclusion")?.blockIds).toEqual(["h4", "p4"]);

    const headings = structure.blocks.filter((block) => block.kind === "heading");
    expect(headings.map((block) => block.eligibility)).toEqual(
      Array.from({ length: 4 }, () => ({ eligible: false, reasons: ["heading"] })),
    );
    expect(structure.sections.every((section) => section.id.length > 0)).toBe(true);
  });

  it("keeps every paragraph when Word's ranges include the paragraph mark", () => {
    // As desktop Word reports them: "Whole" ends after the mark, the text before it.
    const fullText = "Report\rIntro.\rEnd.";
    const structure = buildStructure(
      makeStructureFixture(
        [
          { nodeId: "h", type: "heading", text: "Report", range: { startOffset: 0, endOffset: 7 } },
          {
            nodeId: "a",
            type: "paragraph",
            text: "Intro.",
            range: { startOffset: 7, endOffset: 14 },
          },
          {
            nodeId: "b",
            type: "paragraph",
            text: "End.",
            range: { startOffset: 14, endOffset: 18 },
          },
        ],
        { fullText },
      ),
    );
    expect(structure.unmappableNodeIds).toEqual([]);
    expect(structure.blocks.map((b) => fullText.slice(b.documentStart, b.documentEnd))).toEqual([
      "Report",
      "Intro.",
      "End.",
    ]);
  });

  it("assigns stable section ids from ordinal and title", () => {
    const fixture = makeStructureFixture([
      { nodeId: "h1", type: "heading", text: "Same" },
      { nodeId: "p1", type: "paragraph", text: "One." },
      { nodeId: "h2", type: "heading", text: "Same" },
      { nodeId: "p2", type: "paragraph", text: "Two." },
    ]);
    const first = buildStructure(fixture);
    const second = buildStructure(fixture);
    expect(second).toEqual(first);
    expect(first.sections).toHaveLength(2);
    expect(first.sections[0]?.id).toBe(hashText("0:Same"));
    expect(first.sections[1]?.id).toBe(hashText("1:Same"));
    expect(first.sections[0]?.id).not.toBe(first.sections[1]?.id);
  });

  it("validates absolute accept-all offsets and non-zero analysis windows", () => {
    const fixture = makeStructureFixture(
      [
        { nodeId: "b0", type: "paragraph", text: "Zero. Alpha." },
        { nodeId: "b1", type: "paragraph", text: "Beta block." },
        { nodeId: "b2", type: "paragraph", text: "Gamma block." },
      ],
      { analysisStart: 14, analysisEnd: 24 },
    );
    const structure = buildStructure(fixture);
    expect(structure.unmappableNodeIds).toEqual([]);
    const [b0, b1, b2] = structure.blocks;
    expect(b0?.text).toBe("Zero. Alpha.");
    expect(b0?.documentStart).toBe(0);
    expect(b0?.documentEnd).toBe(12);
    expect(fixture.fullText.slice(b0?.documentStart, b0?.documentEnd)).toBe(b0?.text);
    expect(b0?.analysisWindowOverlap).toBeNull();
    expect(b1?.documentStart).toBe(14);
    expect(b1?.documentEnd).toBe(25);
    expect(fixture.fullText.slice(b1?.documentStart, b1?.documentEnd)).toBe(b1?.text);
    expect(b1?.analysisWindowOverlap).toEqual({ start: 14, end: 24 });
    expect(b2?.analysisWindowOverlap).toBeNull();
    for (const block of structure.blocks) {
      expect(block.textHash).toBe(hashText(block.text));
    }
  });

  it("counts unmappable nodes instead of guessing offsets", () => {
    const fixture = makeStructureFixture([
      { nodeId: "ok", type: "paragraph", text: "Mapped text." },
      { nodeId: "missing", type: "paragraph", text: "No range.", omitRange: true },
      {
        nodeId: "wrong",
        type: "paragraph",
        text: "Mismatch.",
        range: { startOffset: 0, endOffset: 4 },
      },
      { nodeId: "container", type: "section" },
    ]);
    const structure = buildStructure(fixture);
    expect(structure.blocks.map((block) => block.nodeId)).toEqual(["ok"]);
    expect(structure.unmappableNodeIds).toEqual(["missing", "wrong"]);
  });

  it("records masked quotation ranges and keeps quoted prose eligible", () => {
    const fixture = makeStructureFixture([
      { nodeId: "quoted", type: "paragraph", text: 'He said "alpha" then left.' },
    ]);
    const [block] = buildStructure(fixture).blocks;
    expect(block?.eligibility).toEqual({ eligible: true, reasons: [] });
    expect(block?.maskedRanges).toEqual([{ start: 8, end: 15 }]);
    expect(block?.text.slice(8, 15)).toBe('"alpha"');
  });

  it("handles an empty document and a document with no headings", () => {
    expect(buildStructure(makeStructureFixture([], { fullText: "" }))).toEqual({
      sections: [],
      blocks: [],
      unmappableNodeIds: [],
    });
    const fixture = makeStructureFixture([
      { nodeId: "a", type: "paragraph", text: "First." },
      { nodeId: "b", type: "paragraph", text: "Second." },
    ]);
    const structure = buildStructure(fixture);
    expect(structure.sections).toHaveLength(1);
    expect(structure.sections[0]?.title).toBe("Preamble");
    expect(structure.sections[0]?.level).toBe(0);
    expect(structure.sections[0]?.blockIds).toEqual(["a", "b"]);
  });

  it("marks every exclusion reason on the block and leaves it ineligible", () => {
    const fixture = makeStructureFixture([
      { nodeId: "cap", type: "caption", text: "Table 1. Caption." },
      { nodeId: "q", type: "paragraph", styleName: "Quote", text: "A quotation." },
      { nodeId: "empty", type: "paragraph", text: "   " },
      { nodeId: "toc", type: "paragraph", styleName: "TOC 1", text: "Contents entry." },
    ]);
    const blocks = buildStructure(fixture).blocks;
    const byId = new Map(blocks.map((block) => [block.nodeId, block]));
    expect(byId.get("cap")?.eligibility).toEqual({ eligible: false, reasons: ["caption"] });
    expect(byId.get("q")?.eligibility).toEqual({ eligible: false, reasons: ["style:Quote"] });
    expect(byId.get("empty")?.eligibility).toEqual({ eligible: false, reasons: ["empty"] });
    expect(byId.get("toc")?.eligibility).toEqual({ eligible: false, reasons: ["style:TOC 1"] });
  });
});
