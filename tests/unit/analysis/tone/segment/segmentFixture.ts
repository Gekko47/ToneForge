import { buildStructure } from "../../../../../src/analysis/structure/buildStructure";
import type { DocumentStructure } from "../../../../../src/analysis/structure/types";
import type { ToneSegment } from "../../../../../src/analysis/tone/segment/segmenter";
import {
  makeStructureFixture,
  type StructureFixtureBlock,
} from "../../../../helpers/structureFixture";

/** `count` words in ten-word sentences. */
export function prose(count: number, stem = "panel"): string {
  const words = Array.from({ length: count }, (_unused, index) => {
    const word = index % 10 === 0 ? "The" : stem;
    return index % 10 === 9 || index === count - 1 ? `${word}.` : word;
  });
  return words.join(" ");
}

export function paragraph(nodeId: string, text: string): StructureFixtureBlock {
  return { nodeId, type: "paragraph", text, styleName: "Normal" };
}

export function heading(nodeId: string, text: string): StructureFixtureBlock {
  return { nodeId, type: "heading", text, styleName: "Heading 1" };
}

export function structureOf(
  blocks: readonly StructureFixtureBlock[],
  window: { analysisStart?: number; analysisEnd?: number } = {},
): { structure: DocumentStructure; fullText: string } {
  const fixture = makeStructureFixture(blocks, window);
  return { structure: buildStructure(fixture), fullText: fixture.fullText };
}

/** A bare segment for sampling and batching tests. */
export function segment(id: string, sectionId: string, wordCount = 100, size = 500): ToneSegment {
  return {
    segmentId: id,
    textHash: id,
    sectionId,
    text: "a".repeat(size),
    wordCount,
    maskedRanges: [],
    parts: [],
  };
}

export function sectionsOf(sections: number, perSection: number): ToneSegment[] {
  return Array.from({ length: sections }, (_unused, section) =>
    Array.from({ length: perSection }, (_other, index) =>
      segment(`s${section}-${index}`, `section-${section}`),
    ),
  ).flat();
}
