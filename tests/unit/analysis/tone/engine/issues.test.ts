/** The passage a difference is compared with is body text, not a cover or heading line. */
import { describe, expect, it } from "vitest";
import type { DepartureCandidate } from "../../../../../src/analysis/tone/compare/departures";
import { buildIssue, type IssueContext } from "../../../../../src/analysis/tone/engine/issues";
import type { SegmentObservation } from "../../../../../src/analysis/tone/contracts/observation";

const span = (segmentId: string, text: string, quoted: string) => {
  const start = text.indexOf(quoted);
  return { segmentId, start, end: start + quoted.length, excerpt: quoted };
};

function compared(text: string, quoted: string): string[] {
  const segments = new Map(
    [
      ["odd", "The pump was surely broken by the crew."],
      ["other", text],
    ].map(([segmentId = "", body = ""]) => [
      segmentId,
      {
        segmentId,
        textHash: segmentId,
        sectionId: segmentId,
        text: body,
        wordCount: 40,
        maskedRanges: [],
        parts: [{ nodeId: segmentId, segmentStart: 0, segmentEnd: body.length, documentStart: 0 }],
      },
    ]),
  );
  const dimension = (segmentId: string, value: string, evidence: string) => ({
    dimension: "T5" as const,
    values: [{ field: "assertionStyle.strength" as const, value }],
    applicable: true,
    origin: "model" as const,
    confidence: "high" as const,
    evidence: [span(segmentId, segments.get(segmentId)?.text ?? "", evidence)],
  });
  const observation: SegmentObservation = {
    segmentId: "other",
    sectionId: "other",
    sectionFunction: "analysis",
    textHash: "other",
    dimensions: [dimension("other", "qualified", quoted)],
  };
  const candidate: DepartureCandidate = {
    id: "tone-1",
    dimension: "T5",
    field: "assertionStyle.strength",
    subcategory: "definitive",
    observed: "categorical",
    baseline: {
      dimension: "T5",
      field: "assertionStyle.strength",
      value: "qualified",
      origin: "inferred",
    },
    comparedWith: "document",
    expected: false,
    documentLevel: false,
    steps: 1,
    sectionId: "odd",
    sectionFunction: "analysis",
    sectionIds: ["odd"],
    segmentIds: ["odd"],
    evidence: dimension("odd", "categorical", "surely broken").evidence,
    confidence: "moderate",
    judged: true,
  };
  const context: IssueContext = {
    segments,
    observations: [observation],
    headings: new Map(),
    analysisStart: 0,
  };
  return buildIssue(candidate, undefined, context)?.comparisonEvidence.map((e) => e.excerpt) ?? [];
}

const BODY = "The valve may have stuck in the cold.";

describe("the passage a difference is compared with", () => {
  it("is the whole sentence the words came from", () => {
    expect(compared(`Pump House Survey\n${BODY} It was shut.`, "may have stuck")).toEqual([BODY]);
  });

  it.each(["Pump House Survey", "Prepared for Mr A. Reed", "3. Findings on the valve"])(
    "is not the line %s",
    (line) => {
      expect(compared(`${line}\n${BODY}`, line)).toEqual([]);
    },
  );

  it("is not a sentence too long to show whole", () => {
    const long = `The valve may have stuck ${"and stayed cold ".repeat(12)}all night.`;
    expect(compared(long, "may have stuck")).toEqual([]);
  });
});
