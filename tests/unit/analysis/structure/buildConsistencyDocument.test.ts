import { describe, expect, it } from "vitest";
import {
  buildConsistencyDocument,
  consistencyNodeLocator,
} from "../../../../src/analysis/structure/buildConsistencyDocument";
import {
  DocumentNodeSchema,
  DocumentSnapshotSchema,
} from "../../../../src/core/domain/DocumentSnapshot";
import { buildSyntheticDocument } from "../../../helpers/syntheticDocument";
import { makeStructureFixture } from "../../../helpers/structureFixture";

/** The inline builder exactly as ConsistencyReview.tsx held it before Batch 15. */
function legacyInlineBuilder(snapshot: {
  nodes: readonly { type: string; text?: string | undefined }[];
}) {
  const sections: string[] = [];
  const blocks = snapshot.nodes.map((node) => {
    const body = node.text ?? "";
    if (node.type !== "heading") return body;
    const title = body.trim();
    if (title.length === 0) return "";
    sections.push(title);
    return `## ${title}`;
  });
  return { text: blocks.join("\n\n"), sections };
}

describe("buildConsistencyDocument parity", () => {
  it("matches the legacy inline builder bytes and structure on fixtures", () => {
    const fixtures = [
      makeStructureFixture([
        { nodeId: "h", type: "heading", text: " Intro " },
        { nodeId: "p", type: "paragraph", text: "Onboarding is manual." },
      ]),
      makeStructureFixture([
        { nodeId: "e", type: "heading", text: "   " },
        { nodeId: "p", type: "paragraph", text: "Body text." },
      ]),
      makeStructureFixture([{ nodeId: "p", type: "paragraph", text: "No headings." }]),
      makeStructureFixture(
        [
          { nodeId: "h1", type: "heading", text: "Section A" },
          { nodeId: "p1", type: "paragraph", text: "First." },
          { nodeId: "h2", type: "heading", text: "Section B" },
          { nodeId: "p2", type: "paragraph", text: "Second." },
        ],
        { contentHash: "revision-hash" },
      ),
    ];
    for (const fixture of fixtures) {
      const expected = legacyInlineBuilder(fixture.snapshot);
      const actual = buildConsistencyDocument(fixture.snapshot);
      expect(actual.text).toBe(expected.text);
      expect(actual.sections).toEqual(expected.sections);
      expect(actual.revision).toBe(fixture.snapshot.contentHash);
    }
  });

  it("matches the legacy builder on a snapshot with a body node and on synthetic documents", () => {
    const withBody = DocumentSnapshotSchema.parse({
      documentId: "doc",
      versionToken: "v1",
      contentHash: "hash",
      structuralHash: "structural",
      capturedAt: "2026-01-01T00:00:00.000Z",
      nodes: [
        DocumentNodeSchema.parse({
          nodeId: "body",
          type: "body",
          sourcePath: "body",
        }),
        DocumentNodeSchema.parse({
          nodeId: "p",
          type: "paragraph",
          text: "Paragraph text.",
          sourcePath: "body/paragraph/0",
        }),
      ],
    });
    expect(buildConsistencyDocument(withBody)).toEqual({
      revision: "hash",
      ...legacyInlineBuilder(withBody),
    });

    const synthetic = buildSyntheticDocument({ words: 1_500, seed: 7 });
    const snapshot = DocumentSnapshotSchema.parse({
      documentId: "synthetic",
      versionToken: "v1",
      contentHash: "synthetic-hash",
      structuralHash: "synthetic-structural",
      capturedAt: "2026-01-01T00:00:00.000Z",
      fullText: synthetic.analysisText,
      analysisText: synthetic.analysisText,
      nodes: [...synthetic.nodes],
    });
    const actual = buildConsistencyDocument(snapshot);
    const expected = legacyInlineBuilder(snapshot);
    expect(actual.text).toBe(expected.text);
    expect(actual.sections).toEqual(expected.sections);
    expect(actual.sections.length).toBeGreaterThan(0);
  });
});

describe("consistencyNodeLocator", () => {
  const snapshot = makeStructureFixture([
    { nodeId: "h", type: "heading", text: "Delay" },
    { nodeId: "p1", type: "paragraph", text: "The delay was ten days. It rained." },
    { nodeId: "p2", type: "paragraph", text: "It rained." },
  ]).snapshot;
  const locate = consistencyNodeLocator(snapshot);
  const { text } = buildConsistencyDocument(snapshot);

  it("maps a projected offset back to its node", () => {
    expect(locate(text.indexOf("ten days"), "ten days")).toBe("p1");
    expect(locate(text.lastIndexOf("It rained."), "It rained.")).toBe("p2");
  });

  it("falls back to the only node holding the quote, else to none", () => {
    expect(locate(0, "ten days")).toBe("p1");
    expect(locate(undefined, "It rained.")).toBeUndefined();
  });
});
