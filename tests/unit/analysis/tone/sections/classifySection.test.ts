import { describe, expect, it } from "vitest";
import {
  SectionFunctionOriginSchema,
  SectionFunctionSchema,
  type SectionFunction,
} from "../../../../../src/analysis/structure/types";
import {
  classifySection,
  type ClassifySectionInput,
  type SectionClassification,
} from "../../../../../src/analysis/tone/sections/classifySection";

function classifyAt(
  title: string,
  index: number,
  sectionCount: number,
  extra: Omit<Partial<ClassifySectionInput>, "title" | "index" | "sectionCount"> = {},
): SectionClassification {
  return classifySection({ title, index, sectionCount, ...extra });
}

const REPRESENTATIVE_HEADINGS: readonly (readonly [string, SectionFunction])[] = [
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

describe("classifySection from headings", () => {
  it("classifies one heading for every function", () => {
    for (const [heading, expected] of REPRESENTATIVE_HEADINGS) {
      const result = classifyAt(heading, 2, 3, { level: 1, wordCount: 120 });
      expect(result.function, heading).toBe(expected);
      expect(result.origin, heading).toBe(expected === "references" ? "position" : "heading");
      expect(result.needsModelClassification, heading).toBe(false);
      expect(result.matchedPattern, heading).toBeDefined();
      SectionFunctionSchema.parse(result.function);
      SectionFunctionOriginSchema.parse(result.origin);
    }
  });

  it("classifies numbered heading variants", () => {
    const cases: readonly (readonly [string, SectionFunction])[] = [
      ["1. Introduction", "introduction"],
      ["1.1 Methodology", "methodology"],
      ["A. Findings", "findings"],
      ["(a) Background", "background"],
      ["Section 2: Conclusions", "conclusions"],
      ["(1) Opinion", "opinion"],
      ["SECTION 3 — Discussion", "discussion"],
    ];
    for (const [heading, expected] of cases) {
      const result = classifyAt(heading, 0, 3, { level: 1, wordCount: 120 });
      expect(result.function, heading).toBe(expected);
      expect(result.origin, heading).toBe("heading");
      expect(result.needsModelClassification, heading).toBe(false);
    }
  });

  it("returns mixed when two heading functions disagree", () => {
    const fromSummary = classifyAt("Summary of conclusions", 2, 3);
    expect(fromSummary).toEqual({
      function: "mixed",
      origin: "heading",
      needsModelClassification: false,
    });
    expect("matchedPattern" in fromSummary).toBe(false);

    const fromScope = classifyAt("Scope of work", 0, 3, { level: 1, wordCount: 30 });
    expect(fromScope.function).toBe("mixed");
    expect(fromScope.origin).toBe("heading");
    expect(fromScope.needsModelClassification).toBe(false);
  });

  it("marks unmatched headings as unknown and needing model classification", () => {
    const result = classifyAt("Other matters", 1, 3, { level: 1, wordCount: 100 });
    expect(result).toEqual({
      function: "unknown",
      origin: "unknown",
      needsModelClassification: true,
    });
    expect("matchedPattern" in result).toBe(false);
  });
});

describe("classifySection inheritance", () => {
  it("inherits the parent function when the child heading matches nothing", () => {
    const parent = classifyAt("Executive Summary", 0, 3, { level: 1, wordCount: 60 });
    const child = classifyAt("Further matters", 1, 3, { level: 2, wordCount: 80, parent });
    expect(child).toEqual({
      function: "executive_summary",
      origin: "inherited",
      needsModelClassification: false,
    });
    expect("matchedPattern" in child).toBe(false);
  });

  it("inherits a mixed parent", () => {
    const parent = classifyAt("Summary of conclusions", 0, 3, { level: 1, wordCount: 60 });
    expect(parent.function).toBe("mixed");
    const child = classifyAt("Further matters", 1, 3, { level: 2, wordCount: 50, parent });
    expect(child.function).toBe("mixed");
    expect(child.origin).toBe("inherited");
  });

  it("does not inherit an unknown parent", () => {
    const parent = classifyAt("Other matters", 0, 3, { level: 1, wordCount: 80 });
    expect(parent.function).toBe("unknown");
    const child = classifyAt("Further matters", 1, 3, { level: 2, wordCount: 80, parent });
    expect(child).toEqual({
      function: "unknown",
      origin: "unknown",
      needsModelClassification: true,
    });
  });
});

describe("classifySection positional hints", () => {
  it("treats a short unheaded first section as the title or cover", () => {
    expect(classifyAt("", 0, 4, { level: 1, wordCount: 12 })).toEqual({
      function: "title_cover",
      origin: "position",
      needsModelClassification: false,
    });
    const preamble = classifyAt("Preamble", 0, 4, { level: 0, wordCount: 20 });
    expect(preamble.function).toBe("title_cover");
    expect(preamble.origin).toBe("position");
    const numberedOnly = classifyAt("1.", 0, 4, { level: 1, wordCount: 8 });
    expect(numberedOnly.function).toBe("title_cover");
  });

  it("does not use the title hint for long, later or titled sections", () => {
    const longFirst = classifyAt("", 0, 4, { level: 1, wordCount: 80 });
    expect(longFirst.function).toBe("unknown");
    expect(longFirst.needsModelClassification).toBe(true);

    const later = classifyAt("", 1, 4, { level: 1, wordCount: 10 });
    expect(later.function).toBe("unknown");

    const noWordCount = classifyAt("", 0, 4, { level: 1 });
    expect(noWordCount.function).toBe("unknown");

    const titled = classifyAt("Title Page", 0, 4, { level: 1, wordCount: 10 });
    expect(titled.function).toBe("title_cover");
    expect(titled.origin).toBe("heading");
  });

  it("recognises a reference list only at the document end", () => {
    const last = classifyAt("References", 3, 4);
    expect(last.function).toBe("references");
    expect(last.origin).toBe("position");
    expect(last.matchedPattern).toBeDefined();
    expect(last.needsModelClassification).toBe(false);

    const documents = classifyAt("Documents considered", 3, 4);
    expect(documents.function).toBe("references");
    expect(documents.origin).toBe("position");

    const mid = classifyAt("References", 1, 4);
    expect(mid.function).toBe("unknown");
    expect(mid.origin).toBe("unknown");
    expect(mid.needsModelClassification).toBe(true);
  });

  it("returns vocabulary-valid values for every outcome", () => {
    const outcomes: readonly ClassifySectionInput[] = [
      { title: "Introduction", index: 0, sectionCount: 3 },
      { title: "Summary of conclusions", index: 0, sectionCount: 3 },
      {
        title: "Further matters",
        index: 1,
        sectionCount: 3,
        parent: { function: "findings", origin: "heading", needsModelClassification: false },
      },
      { title: "Other matters", index: 2, sectionCount: 3 },
      { title: "", index: 0, sectionCount: 1, level: 0, wordCount: 5 },
      { title: "References", index: 2, sectionCount: 3 },
    ];
    for (const input of outcomes) {
      const result = classifySection(input);
      expect(SectionFunctionSchema.parse(result.function)).toBe(result.function);
      expect(SectionFunctionOriginSchema.parse(result.origin)).toBe(result.origin);
    }
  });
});
