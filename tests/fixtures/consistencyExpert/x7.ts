/** X7 findings and conclusions. */
import { pair, statement, type ExpertCategory } from "./kit";

const finding = (text: string, predicate: string) => statement(text, { predicate, ref: "finding" });
const concluding = (text: string, predicate: string) =>
  statement(text, { predicate, links: [{ type: "answers", target: "finding" }] });

export const X7: ExpertCategory = {
  id: "X7",
  status: "supported",
  cases: pair(
    "conclusion contradicting a finding",
    [
      finding("The works were complete.", "the works were complete"),
      concluding("We conclude the works were incomplete.", "the works were incomplete"),
    ],
    [
      finding("The works were complete.", "the works were complete"),
      concluding("We conclude the works were complete.", "the works were complete"),
    ],
  ),
};
