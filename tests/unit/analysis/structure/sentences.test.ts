import { describe, expect, it } from "vitest";
import { scanSentences } from "../../../../src/analysis/structure/sentences";

function spanTexts(text: string, baseOffset = 0): string[] {
  return scanSentences(text, baseOffset).map((span) =>
    text.slice(span.start - baseOffset, span.end - baseOffset),
  );
}

describe("shared sentence scanner", () => {
  it("splits on sentence terminators with absolute offsets", () => {
    const text = "First sentence. Second one! Third?";
    const spans = scanSentences(text);
    expect(spans.map((span) => text.slice(span.start, span.end))).toEqual([
      "First sentence.",
      "Second one!",
      "Third?",
    ]);
    expect(spans.map((span) => span.index)).toEqual([0, 1, 2]);
    spans.forEach((span) => {
      expect(span.start).toBeLessThan(span.end);
    });
  });

  it("protects the closed abbreviation list, decimals and initials", () => {
    expect(spanTexts("Mr. Smith met Dr. Jones at approx. 3 p.m. on 1 Apr.")).toEqual([
      "Mr. Smith met Dr. Jones at approx. 3 p.m. on 1 Apr.",
    ]);
    expect(spanTexts("Use e.g. this and i.e. that.")).toEqual(["Use e.g. this and i.e. that."]);
    expect(spanTexts("The schedule, etc. was reviewed. Next.")).toEqual([
      "The schedule, etc. was reviewed.",
      "Next.",
    ]);
    expect(spanTexts("See et al. for details. Next.")).toEqual([
      "See et al. for details.",
      "Next.",
    ]);
    expect(spanTexts("Smith v. Jones. Next.")).toEqual(["Smith v. Jones.", "Next."]);
    expect(spanTexts("It measured 3.5 metres. Dr. A. Smith agreed.")).toEqual([
      "It measured 3.5 metres.",
      "Dr. A. Smith agreed.",
    ]);
    expect(spanTexts("File No. 42 is ready.")).toEqual(["File No. 42 is ready."]);
    expect(spanTexts("Figure 1. Fig. 2 confirms.")).toEqual(["Figure 1.", "Fig. 2 confirms."]);
  });

  it("protects St, Ltd and dates while keeping genuine sentence endings", () => {
    const text = "Mr. A. Smith of J. Bloggs Ltd. visited St. Mary's on 3 Jan. 2024.";
    expect(spanTexts(text)).toEqual([text]);
    expect(spanTexts("The hearing was on 3 Feb. 2024. Next.")).toEqual([
      "The hearing was on 3 Feb. 2024.",
      "Next.",
    ]);
    expect(spanTexts("The report may. Next.")).toEqual(["The report may.", "Next."]);
    expect(spanTexts("The report was issued in Jan. Next.")).toEqual([
      "The report was issued in Jan.",
      "Next.",
    ]);
  });

  it("includes closing quotes with their sentence", () => {
    expect(spanTexts('He said "Stop." Then left.')).toEqual(['He said "Stop."', "Then left."]);
  });

  it("ends a sentence that carries a footnote mark", () => {
    expect(
      spanTexts("It took eleven weeks.\u0002 The cost rose.\u0002\u0002 Then it stopped."),
    ).toEqual(["It took eleven weeks.\u0002", "The cost rose.\u0002\u0002", "Then it stopped."]);
  });

  it("treats line breaks as sentence boundaries", () => {
    expect(spanTexts("First line without period\nSecond paragraph ends.")).toEqual([
      "First line without period",
      "Second paragraph ends.",
    ]);
    expect(spanTexts("Windows line\r\nNext line")).toEqual(["Windows line", "Next line"]);
  });

  it("trims surrounding whitespace and maps through a base offset", () => {
    const text = "  trailing text  ";
    const spans = scanSentences(text);
    expect(spans).toEqual([{ index: 0, start: 2, end: 15 }]);
    expect(text.slice(spans[0]!.start, spans[0]!.end)).toBe("trailing text");

    const mapped = scanSentences("First. Next.", 100);
    expect(mapped).toEqual([
      { index: 0, start: 100, end: 106 },
      { index: 1, start: 107, end: 112 },
    ]);
  });

  it("returns no spans for empty or whitespace-only text", () => {
    expect(scanSentences("")).toEqual([]);
    expect(scanSentences("   \n\t ")).toEqual([]);
  });
});
