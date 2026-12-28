/** What a section is for, in the author's words. */
import type { SectionFunction } from "../../analysis/structure";

export const PURPOSE_NAMES: Readonly<Record<SectionFunction, string>> = {
  title_cover: "Title page",
  executive_summary: "Summary",
  introduction: "Introduction",
  instructions: "Instructions",
  background: "Background",
  chronology: "Order of events",
  methodology: "Method",
  evidence_considered: "Evidence considered",
  analysis: "Analysis",
  findings: "Findings",
  discussion: "Discussion",
  opinion: "Opinion",
  limitations_assumptions: "Limits and assumptions",
  conclusions: "Conclusions",
  recommendations: "Recommendations",
  responses_to_questions: "Answers to questions",
  appendices: "Appendix",
  references: "List of sources",
  tables_data: "Tables and data",
  unknown: "Not clear from the heading",
  mixed: "More than one",
};
