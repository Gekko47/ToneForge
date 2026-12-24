/** X2 assumptions and dependencies. */
import { pair, statement, type ExpertCategory } from "./kit";

const rate = (text: string, raw: string) =>
  statement(text, {
    claimClass: "ASSUMPTION",
    predicate: "the assumed productivity rate",
    values: [{ raw }],
  });

export const X2: ExpertCategory = {
  id: "X2",
  status: "partial",
  cases: [
    ...pair(
      "assumption restated differently",
      [rate("We assume 40 m per day.", "40 m"), rate("The assumed rate is 60 m per day.", "60 m")],
      [rate("We assume 40 m per day.", "40 m"), rate("The assumed rate is 40 m per day.", "40 m")],
    ),
    ...pair(
      "conclusion resting on a withdrawn assumption",
      [
        statement("We no longer assume early access.", {
          claimClass: "ASSUMPTION",
          predicate: "assumption of early access",
          polarity: "negative",
        }),
        statement("Completion in May follows from early access.", {
          predicate: "completion date conclusion",
        }),
      ],
      [],
    ),
  ],
};
