/** X7 findings and conclusions. */
import { pair, statement, type ExpertCategory } from "./kit";

const works = (text: string, predicate: string) => statement(text, { predicate });

export const X7: ExpertCategory = {
  id: "X7",
  status: "gap",
  cases: pair(
    "conclusion contradicting a finding",
    [
      works("The works were complete.", "the works were complete"),
      works("We conclude the works were incomplete.", "the works were incomplete"),
    ],
    [
      works("The works were complete.", "the works were complete"),
      works("We conclude the works were complete.", "the works were complete"),
    ],
  ),
};
