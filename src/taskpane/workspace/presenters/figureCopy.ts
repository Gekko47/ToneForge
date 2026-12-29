/** What a figure finding says it is and why it matters. */
import type { DeterministicFinding } from "../../../analysis/deterministic/contracts";

const WORKING_REASON = "A reader who checks one sum and finds it wrong will doubt the rest.";
const WORKING: FigureCopy = ["The working and the figure given do not agree.", WORKING_REASON];
/** Summary and reason for each kind of figure question; none keeps the usual summary. */
type FigureCopy = readonly [string | undefined, string];
const FIGURE_COPY: Readonly<Record<string, FigureCopy>> = {
  sum: WORKING,
  table: WORKING,
  date: ["The date, day or time given here cannot be right as written.", WORKING_REASON],
  twice: [
    "Two values are given for what looks like one thing.",
    "The reader cannot tell which figure you rely on.",
  ],
  basis: [
    "The basis of this period is not clear.",
    "Calendar days and working days give different periods.",
  ],
};

/** The check writes the kind of question as the second field of the group key. */
export function figureCopyOf(finding: DeterministicFinding): FigureCopy {
  const question = finding.deterministic?.occurrenceGroupKey?.split("|")[1] ?? "";
  return FIGURE_COPY[question] ?? [undefined, WORKING_REASON];
}
