/** X4 methodology and calculations. No arithmetic is recomputed. */
import { pair, statement, type ExpertCategory } from "./kit";

const total = (text: string, raw: string) =>
  statement(text, {
    claimClass: "CALCULATION",
    predicate: "the total delay duration",
    values: [{ raw }],
  });

export const X4: ExpertCategory = {
  id: "X4",
  status: "partial",
  cases: [
    ...pair(
      "result differs between analysis and conclusion",
      [
        total("The analysis gives 120 days.", "120 days"),
        total("We conclude on 150 days.", "150 days"),
      ],
      [
        total("The analysis gives 120 days.", "120 days"),
        total("We conclude on 120 days.", "120 days"),
      ],
    ),
    ...pair(
      "method described is not the method used",
      [
        statement("We used a time impact analysis.", { predicate: "method described" }),
        statement("The figures come from an as-planned comparison.", {
          predicate: "method applied",
        }),
      ],
      [],
    ),
  ],
};
