import { describe, it } from "vitest";
import { classifySection } from "../../../src/analysis/tone/sections/classifySection";
import { expectWithinBudget, measureMedian, perfGuardsSkipped } from "../../helpers/perfBudget";

const HEADINGS: readonly string[] = [
  "Title Page",
  "Executive Summary",
  "1. Introduction",
  "1.1 Background",
  "Methodology",
  "A. Evidence Considered",
  "Analysis",
  "Findings",
  "Discussion",
  "Opinion",
  "Limitations and Assumptions",
  "Conclusions",
  "Recommendations",
  "Responses to Questions",
  "Appendix",
  "Tables and Data",
  "Further matters",
  "Other matters",
  "References",
];

const SECTION_COUNT = 40;
const REPETITIONS = 100;

const SECTIONS: readonly string[] = Array.from({ length: SECTION_COUNT }, (_, index) =>
  index === SECTION_COUNT - 1 ? "References" : (HEADINGS[index % HEADINGS.length] ?? ""),
);

function classifyFortySections(): void {
  SECTIONS.forEach((title, index) => {
    classifySection({ title, index, sectionCount: SECTION_COUNT, level: 1, wordCount: 120 });
  });
}

describe("tone section classification performance", () => {
  it("classifies 40 sections 100 times within 10 ms", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[tone-sections-perf] skipped (TF_PERF=skip): no measurement was recorded");
      return;
    }
    const medianMs = await measureMedian(() => {
      Array.from({ length: REPETITIONS }).forEach(() => {
        classifyFortySections();
      });
    });
    console.warn(
      `[tone-sections-perf] classify median of 5 on 40 sections x100: ${medianMs.toFixed(1)} ms`,
    );
    expectWithinBudget(medianMs, 10, 2, "tone section classification");
  });
});
