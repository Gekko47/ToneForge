import { describe, expect, it } from "vitest";
import {
  blockExclusionReasons,
  detectMaskedRanges,
  styleExclusionReason,
} from "../../../../src/analysis/structure/exclusions";

describe("structure exclusion reasons", () => {
  it("maps each excluded node type to its closed reason", () => {
    const cases = [
      ["header", "header"],
      ["footer", "footer"],
      ["footnote", "footnote"],
      ["endnote", "endnote"],
      ["comment", "comment"],
      ["textBox", "textBox"],
      ["shape", "shape"],
      ["smartArt", "smartArt"],
      ["image", "image"],
      ["table", "table"],
      ["tableCell", "tableCell"],
      ["caption", "caption"],
      ["heading", "heading"],
    ] as const;
    for (const [kind, reason] of cases) {
      expect(blockExclusionReasons({ kind, text: "Some text." }), kind).toEqual([reason]);
    }
  });

  it("does not exclude ordinary prose node types", () => {
    expect(blockExclusionReasons({ kind: "paragraph", text: "Prose." })).toEqual([]);
    expect(blockExclusionReasons({ kind: "listItem", text: "Item." })).toEqual([]);
    expect(blockExclusionReasons({ kind: "contentControl", text: "Content." })).toEqual([]);
    expect(blockExclusionReasons({ kind: "field", text: "Field." })).toEqual([]);
  });

  it("excludes the closed style list with a style:<name> reason", () => {
    const styles = [
      "Quote",
      "Intense Quote",
      "Block Text",
      "Code",
      "Source Code",
      "Preformatted",
      "Bibliography",
      "TOC 1",
      "TOC Heading",
    ];
    for (const styleName of styles) {
      expect(styleExclusionReason(styleName), styleName).toBe(`style:${styleName}`);
      expect(blockExclusionReasons({ kind: "paragraph", styleName, text: "Quoted." })).toEqual([
        `style:${styleName}`,
      ]);
    }
  });

  it("matches closed style names case-insensitively and leaves other styles alone", () => {
    expect(styleExclusionReason("quote")).toBe("style:quote");
    expect(styleExclusionReason(" toc 2 ")).toBe("style:toc 2");
    expect(styleExclusionReason("Normal")).toBeNull();
    expect(styleExclusionReason("Quotation")).toBeNull();
    expect(styleExclusionReason("Heading 1")).toBeNull();
    expect(styleExclusionReason(undefined)).toBeNull();
    expect(styleExclusionReason("   ")).toBeNull();
  });

  it("marks whitespace-only text as empty", () => {
    expect(blockExclusionReasons({ kind: "paragraph", text: "" })).toEqual(["empty"]);
    expect(blockExclusionReasons({ kind: "paragraph", text: " \n\t " })).toEqual(["empty"]);
  });

  it("collects reasons deterministically: type, then style, then empty", () => {
    expect(blockExclusionReasons({ kind: "heading", styleName: "Quote", text: "   " })).toEqual([
      "heading",
      "style:Quote",
      "empty",
    ]);
  });

  it("returns inline quote spans node-relative and keeps the block eligible", () => {
    const text = 'He said "alpha" then "beta" here.';
    expect(detectMaskedRanges(text)).toEqual([
      { start: 8, end: 15 },
      { start: 21, end: 27 },
    ]);
    expect(detectMaskedRanges("No quotations.")).toEqual([]);
  });
});
