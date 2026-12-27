import { describe, expect, it } from "vitest";
import {
  HEADING_PATTERNS,
  matchHeadingPatterns,
  normalizeHeading,
  stripLeadingNumbering,
  type ClassifiableSectionFunction,
} from "../../../../../src/analysis/tone/sections/functionLexicon";

const REPRESENTATIVE_HEADINGS: readonly (readonly [string, ClassifiableSectionFunction])[] = [
  ["Title Page", "title_cover"],
  ["Executive Summary", "executive_summary"],
  ["Introduction", "introduction"],
  ["Instructions", "instructions"],
  ["Background", "background"],
  ["Chronology", "chronology"],
  ["Methodology", "methodology"],
  ["Evidence Considered", "evidence_considered"],
  ["Analysis", "analysis"],
  ["Findings", "findings"],
  ["Discussion", "discussion"],
  ["Opinion", "opinion"],
  ["Limitations and Assumptions", "limitations_assumptions"],
  ["Conclusions", "conclusions"],
  ["Recommendations", "recommendations"],
  ["Responses to Questions", "responses_to_questions"],
  ["Appendix", "appendices"],
  ["References", "references"],
  ["Tables and Data", "tables_data"],
];

function matchedFunctions(title: string, atDocumentEnd: boolean): string[] {
  return matchHeadingPatterns(title, { atDocumentEnd }).map((match) => match.function);
}

describe("function lexicon patterns", () => {
  it("compiles every pattern once at module scope, anchored and case-insensitive", () => {
    expect(HEADING_PATTERNS).toHaveLength(19);
    for (const entry of HEADING_PATTERNS) {
      expect(entry.pattern.flags, entry.function).toBe("i");
      expect(entry.pattern.source.startsWith("^(?:"), entry.function).toBe(true);
      expect(entry.requiresDocumentEnd, entry.function).toBe(entry.function === "references");
    }
  });

  it("maps one representative heading to every classifiable function", () => {
    expect(REPRESENTATIVE_HEADINGS).toHaveLength(HEADING_PATTERNS.length);
    for (const [heading, expected] of REPRESENTATIVE_HEADINGS) {
      expect(matchedFunctions(heading, true), heading).toEqual([expected]);
    }
  });

  it("matches case-insensitively and keeps patterns anchored to the start", () => {
    expect(matchedFunctions("EXECUTIVE SUMMARY", true)).toEqual(["executive_summary"]);
    expect(matchedFunctions("2.1 Discussion of Findings", true)).toEqual(["discussion"]);
    expect(matchedFunctions("Our conclusions", true)).toEqual([]);
    expect(matchedFunctions("Conclusions and recommendations", true)).toEqual(["conclusions"]);
    expect(matchedFunctions("", true)).toEqual([]);
  });

  it("does not classify a table of contents as tabular data", () => {
    expect(matchedFunctions("Table of contents", true)).toEqual([]);
    expect(matchedFunctions("List of tables", true)).toEqual(["tables_data"]);
  });

  it("only recognises a reference list at the document end", () => {
    expect(matchedFunctions("References", false)).toEqual([]);
    expect(matchedFunctions("References", true)).toEqual(["references"]);
    expect(matchedFunctions("Documents considered", true)).toEqual(["references"]);
    expect(matchedFunctions("Documents considered", false)).toEqual([]);
    expect(matchedFunctions("Documents reviewed", true)).toEqual(["evidence_considered"]);
  });

  it("reports every matching function so callers can treat disagreement as mixed", () => {
    expect(matchedFunctions("Summary of conclusions", true)).toEqual([
      "executive_summary",
      "conclusions",
    ]);
    expect(matchedFunctions("Scope of work", true)).toEqual(["introduction", "instructions"]);
  });
});

describe("stripLeadingNumbering", () => {
  it("removes the supported numbering forms", () => {
    const cases: readonly (readonly [string, string])[] = [
      ["1. Introduction", "Introduction"],
      ["1.1 Methodology", "Methodology"],
      ["1.1.2. Background", "Background"],
      ["A. Findings", "Findings"],
      ["(a) Background", "Background"],
      ["(1) Opinion", "Opinion"],
      ["Section 2: Conclusions", "Conclusions"],
      ["SECTION 3 — Discussion", "Discussion"],
      ["Part 4 - Appendices", "Appendices"],
      ["Section 2: 3.1 Methodology", "Methodology"],
    ];
    for (const [input, expected] of cases) {
      expect(stripLeadingNumbering(input), input).toBe(expected);
    }
  });

  it("keeps years and unnumbered headings intact", () => {
    expect(stripLeadingNumbering("2024 Review")).toBe("2024 Review");
    expect(stripLeadingNumbering("2 Background")).toBe("Background");
    expect(stripLeadingNumbering("Terms of Reference")).toBe("Terms of Reference");
    expect(stripLeadingNumbering("  Background  ")).toBe("Background");
    expect(stripLeadingNumbering("Section 1")).toBe("");
  });
});

describe("normalizeHeading", () => {
  it("collapses whitespace and drops trailing punctuation", () => {
    expect(normalizeHeading("  Executive   Summary:  ")).toBe("Executive Summary");
    expect(normalizeHeading("1.2 Findings of Fact.")).toBe("Findings of Fact");
    expect(normalizeHeading("(a)\tBackground")).toBe("Background");
    expect(normalizeHeading("   ")).toBe("");
  });
});
