import { describe, expect, it } from "vitest";
import { segmentStructure } from "../../../../../src/analysis/tone/segment/segmenter";
import { heading, paragraph, prose, structureOf } from "./segmentFixture";

describe("segmentStructure", () => {
  it("merges adjacent short blocks of one section up to the target", () => {
    const { structure } = structureOf([
      heading("h1", "Findings"),
      paragraph("p1", prose(60)),
      paragraph("p2", prose(60)),
      paragraph("p3", prose(60)),
      paragraph("p4", prose(60)),
    ]);
    const { segments } = segmentStructure(structure);
    expect(segments.map((segment) => segment.wordCount)).toEqual([120, 120]);
    expect(segments[0]?.text).toBe(`${prose(60)}\n${prose(60)}`);
  });

  it("never merges across sections and skips unmergeable fragments", () => {
    const { structure } = structureOf([
      heading("h1", "Findings"),
      paragraph("p1", prose(30)),
      heading("h2", "Opinion"),
      paragraph("p2", prose(30)),
    ]);
    const result = segmentStructure(structure);
    expect(result.segments).toEqual([]);
    expect(result.skippedSegments).toBe(2);
  });

  it("folds a short tail into the previous segment", () => {
    const { structure } = structureOf([paragraph("p1", prose(150)), paragraph("p2", prose(20))]);
    expect(segmentStructure(structure).segments.map((segment) => segment.wordCount)).toEqual([170]);
  });

  it.each([
    ["between two full-length ones", [245, 25, 245]],
    ["after a full-length one", [245, 25]],
    ["before a full-length one", [25, 245]],
  ])("reads a short paragraph %s", (_where, lengths) => {
    const blocks = lengths.map((count, index) => paragraph(`p${index}`, prose(count)));
    const { segments, skippedSegments } = segmentStructure(structureOf(blocks).structure);
    expect(skippedSegments).toBe(0);
    expect(new Set(segments.flatMap(({ parts }) => parts.map(({ nodeId }) => nodeId))).size).toBe(
      lengths.length,
    );
  });

  it("splits a long block at sentence boundaries with exact document offsets", () => {
    const { structure, fullText } = structureOf([paragraph("p1", prose(600))]);
    const { segments } = segmentStructure(structure);
    expect(segments.length).toBeGreaterThan(1);
    segments.forEach((segment) => {
      expect(segment.wordCount).toBeLessThanOrEqual(250);
      expect(segment.text.endsWith(".")).toBe(true);
      segment.parts.forEach((part) => {
        const length = part.segmentEnd - part.segmentStart;
        expect(fullText.slice(part.documentStart, part.documentStart + length)).toBe(
          segment.text.slice(part.segmentStart, part.segmentEnd),
        );
      });
    });
  });

  it("gives stable ids, distinct even for repeated text", () => {
    const blocks = [paragraph("p1", prose(200)), paragraph("p2", prose(200))];
    const first = segmentStructure(structureOf(blocks).structure).segments;
    const again = segmentStructure(structureOf(blocks).structure).segments;
    expect(again.map((segment) => segment.segmentId)).toEqual(
      first.map((segment) => segment.segmentId),
    );
    expect(new Set(first.map((segment) => segment.segmentId)).size).toBe(first.length);
  });

  it("keeps only in-window text and counts what is excluded", () => {
    const quoted = `${prose(50)} "quoted party words here"`;
    const blocks = [heading("h1", "Findings"), paragraph("p1", quoted), paragraph("p2", prose(50))];
    const full = structureOf(blocks);
    const windowEnd = full.fullText.indexOf(quoted) + quoted.length;
    const result = segmentStructure(structureOf(blocks, { analysisEnd: windowEnd }).structure);
    expect(result.segments).toHaveLength(1);
    expect(result.segments[0]?.text).toBe(quoted);
    expect(result.segments[0]?.wordCount).toBe(50);
    expect(result.excludedByReason).toEqual({ heading: "Findings".length });
    expect(result.eligibleCharacters).toBe(quoted.length);
  });
});
