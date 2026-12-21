import { describe, expect, it } from "vitest";
import { buildStructure, diffBlocks } from "../../../../src/analysis/structure/buildStructure";
import { DocumentSnapshotSchema } from "../../../../src/core/domain/DocumentSnapshot";
import { buildSyntheticDocument, editBlock } from "../../../helpers/syntheticDocument";
import { makeStructureFixture } from "../../../helpers/structureFixture";

function structureOf(blocks: Parameters<typeof makeStructureFixture>[0]) {
  return buildStructure(makeStructureFixture(blocks)).blocks;
}

describe("structure change detection", () => {
  it("reports no changes for identical structures", () => {
    const blocks = structureOf([
      { nodeId: "a", type: "paragraph", text: "Alpha." },
      { nodeId: "b", type: "paragraph", text: "Beta." },
    ]);
    expect(diffBlocks(blocks, blocks)).toEqual({ changed: [], added: [], removed: [] });
  });

  it("keys by nodeId so text edits are changed and insertions do not mark later blocks", () => {
    const before = structureOf([
      { nodeId: "a", type: "paragraph", text: "Alpha." },
      { nodeId: "b", type: "paragraph", text: "Beta." },
      { nodeId: "c", type: "paragraph", text: "Gamma." },
    ]);
    const afterEdit = structureOf([
      { nodeId: "a", type: "paragraph", text: "Alpha." },
      { nodeId: "b", type: "paragraph", text: "Beta edited." },
      { nodeId: "c", type: "paragraph", text: "Gamma." },
    ]);
    const edited = diffBlocks(before, afterEdit);
    expect(edited.changed.map((block) => block.nodeId)).toEqual(["b"]);
    expect(edited.added).toEqual([]);
    expect(edited.removed).toEqual([]);

    const afterInsert = structureOf([
      { nodeId: "a", type: "paragraph", text: "Alpha." },
      { nodeId: "insert", type: "paragraph", text: "Inserted." },
      { nodeId: "b", type: "paragraph", text: "Beta." },
      { nodeId: "c", type: "paragraph", text: "Gamma." },
    ]);
    const inserted = diffBlocks(before, afterInsert);
    expect(inserted.added.map((block) => block.nodeId)).toEqual(["insert"]);
    expect(inserted.changed).toEqual([]);
    expect(inserted.removed).toEqual([]);

    const afterRemove = structureOf([
      { nodeId: "a", type: "paragraph", text: "Alpha." },
      { nodeId: "c", type: "paragraph", text: "Gamma." },
    ]);
    const removed = diffBlocks(before, afterRemove);
    expect(removed.removed.map((block) => block.nodeId)).toEqual(["b"]);
    expect(removed.changed).toEqual([]);
    expect(removed.added).toEqual([]);
  });

  it("falls back to position when node ids change", () => {
    const before = structureOf([
      { nodeId: "a", type: "paragraph", text: "Alpha." },
      { nodeId: "b", type: "paragraph", text: "Beta." },
    ]);
    const after = structureOf([
      { nodeId: "x", type: "paragraph", text: "Alpha." },
      { nodeId: "y", type: "paragraph", text: "Beta changed." },
    ]);
    const diff = diffBlocks(before, after);
    expect(diff.changed.map((block) => block.nodeId)).toEqual(["y"]);
    expect(diff.added).toEqual([]);
    expect(diff.removed).toEqual([]);
  });

  it("reports added and removed when lists differ in length without id matches", () => {
    const before = structureOf([{ nodeId: "old", type: "paragraph", text: "Alpha." }]);
    const after = structureOf([
      { nodeId: "new-1", type: "paragraph", text: "Alpha." },
      { nodeId: "new-2", type: "paragraph", text: "Beta." },
    ]);
    const diff = diffBlocks(before, after);
    expect(diff.added.map((block) => block.nodeId)).toEqual(["new-2"]);
    expect(diff.removed).toEqual([]);
    expect(diff.changed).toEqual([]);
  });

  it("detects one edited block in a synthetic document despite shifted later offsets", () => {
    const synthetic = buildSyntheticDocument({ words: 1_200, seed: 5 });
    const snapshot = DocumentSnapshotSchema.parse({
      documentId: "synthetic",
      versionToken: "v1",
      contentHash: "hash",
      structuralHash: "structural",
      capturedAt: "2026-01-01T00:00:00.000Z",
      fullText: synthetic.analysisText,
      analysisText: synthetic.analysisText,
      nodes: [...synthetic.nodes],
    });
    const previous = buildStructure({
      snapshot,
      formatting: synthetic.formatting,
      fullText: synthetic.analysisText,
      analysisStart: 0,
      analysisEnd: synthetic.analysisText.length,
    }).blocks;

    const paragraphIndex = synthetic.formatting.paragraphs.findIndex(
      (paragraph) => paragraph.nodeId?.startsWith("synthetic-paragraph-") === true,
    );
    expect(paragraphIndex).toBeGreaterThanOrEqual(0);
    const edited = editBlock(
      synthetic,
      paragraphIndex,
      "A completely rewritten paragraph of prose.",
    );
    const nextSnapshot = DocumentSnapshotSchema.parse({
      ...snapshot,
      fullText: edited.analysisText,
      analysisText: edited.analysisText,
      nodes: [...edited.nodes],
    });
    const next = buildStructure({
      snapshot: nextSnapshot,
      formatting: edited.formatting,
      fullText: edited.analysisText,
      analysisStart: 0,
      analysisEnd: edited.analysisText.length,
    }).blocks;

    const diff = diffBlocks(previous, next);
    expect(diff.added).toEqual([]);
    expect(diff.removed).toEqual([]);
    expect(diff.changed).toHaveLength(1);
    expect(diff.changed[0]?.text).toBe("A completely rewritten paragraph of prose.");
  });
});
