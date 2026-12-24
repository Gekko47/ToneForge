/** X8 scenarios and sensitivity. */
import { pair, statement, type ExpertCategory } from "./kit";

const result = (text: string, raw: string, type: string) =>
  statement(text, {
    predicate: "the delay result",
    values: [{ raw }],
    scenario: { type },
  });

export const X8: ExpertCategory = {
  id: "X8",
  status: "partial",
  cases: [
    ...pair(
      "one scenario given two results",
      [
        result("The primary case gives 30 days.", "30 days", "primary"),
        result("In the primary case the result is 45 days.", "45 days", "primary"),
      ],
      [
        result("The primary case gives 30 days.", "30 days", "primary"),
        result("In the primary case the result is 30 days.", "30 days", "primary"),
      ],
    ),
    ...pair(
      "scenario result presented as universal",
      [
        result("The sensitivity case gives 10 days.", "10 days", "sensitivity"),
        statement("The delay is 10 days.", {
          predicate: "the delay result",
          values: [{ raw: "10 days" }],
        }),
      ],
      [],
    ),
  ],
};
