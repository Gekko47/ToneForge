import { describe, expect, it } from "vitest";
import {
  countStatements,
  previewStatements,
  segmentDocument,
} from "../../../../src/analysis/consistency/statements";

describe("splitting a document into statements", () => {
  it("splits text into trimmed non-empty statements", () => {
    expect(previewStatements("  First.  \n\nSecond!  ")).toEqual(["First.", "Second!"]);
    expect(previewStatements("")).toEqual([]);
  });

  it("segments with stable session ids and reads section identity from headings", () => {
    const statements = segmentDocument("## Intro\n\nAlpha. Beta.");
    expect(statements.map((statement) => statement.id)).toEqual(["s-0", "s-1"]);
    expect(statements.map((statement) => statement.section)).toEqual(["Intro", "Intro"]);
    expect(statements[0]?.index).toBe(0);
  });

  it("attributes statements to multiple markdown sections", () => {
    const statements = segmentDocument("Opening.\n\n## One\n\nAlpha. Beta.\n\n## Two\n\nGamma.");
    expect(statements.map((statement) => statement.text)).toEqual([
      "Opening.",
      "Alpha.",
      "Beta.",
      "Gamma.",
    ]);
    expect(statements.map((statement) => statement.section)).toEqual(["", "One", "One", "Two"]);
  });

  it("counts a section's paragraphs as the whole document would", () => {
    expect(countStatements([{ text: "Alpha. Beta." }, { text: "Gamma." }])).toBe(3);
    expect(countStatements([])).toBe(0);
  });
});
