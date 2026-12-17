import { describe, expect, it } from "vitest";
import {
  formatTerminology,
  formatTermList,
  parseTerminology,
  parseTermList,
  TERMINOLOGY_NOUNS,
} from "../../../../src/taskpane/settings/terminologyText";

describe("parseTerminology", () => {
  it("parses term/replacement pairs from separate lines", () => {
    const result = parseTerminology("colour: color\ncentre: center\n");
    expect(result.error).toBeNull();
    expect(result.values).toEqual({ colour: "color", centre: "center" });
  });

  it("trims surrounding whitespace and the separator halves", () => {
    const result = parseTerminology("  colour :  color  ");
    expect(result.error).toBeNull();
    expect(result.values).toEqual({ colour: "color" });
  });

  it("keeps a colon that appears in the replacement", () => {
    const result = parseTerminology("note: see: below");
    expect(result.error).toBeNull();
    expect(result.values).toEqual({ note: "see: below" });
  });

  it("skips blank lines while keeping raw line numbers in errors", () => {
    const result = parseTerminology("colour: color\n\nmissing-colon");
    expect(result.error).toBe('Terminology line 3 must use "term: replacement".');
  });

  it("handles CRLF line endings", () => {
    const result = parseTerminology("colour: color\r\ncentre: center\r\n");
    expect(result.error).toBeNull();
    expect(result.values).toEqual({ colour: "color", centre: "center" });
  });

  it("reports a line without a colon", () => {
    const result = parseTerminology("colour color");
    expect(result.error).toBe('Terminology line 1 must use "term: replacement".');
  });

  it("reports a line that starts with the separator", () => {
    const result = parseTerminology(": color");
    expect(result.error).toBe('Terminology line 1 must use "term: replacement".');
  });

  it("reports a missing replacement on the right", () => {
    const result = parseTerminology("colour:  ");
    expect(result.error).toBe("Terminology line 1 needs both a term and a replacement.");
  });

  it("reports duplicate terms and keeps the values parsed so far", () => {
    const result = parseTerminology("colour: color\ncolour: colour");
    expect(result.error).toBe('Terminology "colour" is listed more than once.');
    expect(result.values).toEqual({ colour: "color" });
  });

  it("short-circuits on the first error", () => {
    const result = parseTerminology("bad-line\nsecond-bad-line");
    expect(result.error).toBe('Terminology line 1 must use "term: replacement".');
    expect(result.values).toEqual({});
  });

  it("uses custom nouns in error messages", () => {
    const result = parseTerminology("bad-line", {
      subject: "Abbreviation",
      left: "abbreviation",
      right: "expansion",
    });
    expect(result.error).toBe('Abbreviation line 1 must use "abbreviation: expansion".');
  });

  it("treats an empty input as an empty record", () => {
    expect(parseTerminology("")).toEqual({ values: {}, error: null });
  });
});

describe("formatTerminology", () => {
  it("formats each pair on its own line", () => {
    expect(formatTerminology({ colour: "color", centre: "center" })).toBe(
      "colour: color\ncentre: center",
    );
  });

  it("round-trips through parseTerminology", () => {
    const values = { colour: "color", centre: "center" };
    expect(parseTerminology(formatTerminology(values))).toEqual({ values, error: null });
  });
});

describe("parseTermList", () => {
  it("splits terms across lines, trimming and dropping blanks", () => {
    expect(parseTermList(" first \r\n\nsecond\t\n")).toEqual(["first", "second"]);
  });

  it("returns an empty list for blank input", () => {
    expect(parseTermList("\n \n")).toEqual([]);
  });

  it("round-trips through formatTermList", () => {
    const terms = ["first", "second"];
    expect(parseTermList(formatTermList(terms))).toEqual(terms);
  });
});

describe("TERMINOLOGY_NOUNS", () => {
  it("defaults to Terminology, term and replacement", () => {
    expect(TERMINOLOGY_NOUNS).toEqual({
      subject: "Terminology",
      left: "term",
      right: "replacement",
    });
  });
});
