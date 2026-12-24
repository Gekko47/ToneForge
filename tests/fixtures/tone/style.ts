import { fixture } from "./types";

/** T10 technical depth, T11 sentences, T12 paragraphs, T13 linking. */
export const STYLE_FIXTURES = [
  fixture("T10", "technicality.density", "high", "low", "appendices"),
  fixture("T11", "sentenceArchitecture.complexity", "complex", "simple", "executive_summary"),
  fixture("T12", "paragraphArchitecture.targetWords", 60, 200, "executive_summary"),
  fixture("T13", "transitions", "explicit", "implicit", "appendices"),
];
