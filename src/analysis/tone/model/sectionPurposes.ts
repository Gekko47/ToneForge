/** What each kind of section is for, in the words a model is given. */
import type { SectionFunction } from "../../structure/types";

export const SECTION_PURPOSES: Readonly<Record<Exclude<SectionFunction, "unknown">, string>> = {
  title_cover: "names the report, its author and its date",
  executive_summary: "gives the main points of the whole report in short",
  introduction: "says who the author is and what the report covers",
  instructions: "says what the author was asked to do, and by whom",
  background: "gives facts the reader needs before the analysis",
  chronology: "lists events in order of date",
  methodology: "says how the work was done",
  evidence_considered: "describes the documents, tests or inspections relied on",
  analysis: "reasons from the evidence",
  findings: "states what was found",
  discussion: "weighs different explanations or arguments",
  opinion: "gives the author's opinion with reasons",
  limitations_assumptions: "states limits, assumptions or reservations",
  conclusions: "gives the final conclusions",
  recommendations: "says what should be done next",
  responses_to_questions: "answers set questions one by one",
  appendices: "holds supporting material",
  references: "lists sources",
  tables_data: "holds tables or figures",
  mixed: "does two or more of these jobs, with none dominant",
};
