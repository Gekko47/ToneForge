/** X1 instructions and terms of reference. */
import { pair, statement, type ExpertCategory } from "./kit";

const all = statement("We were instructed to assess all delay events.", {
  predicate: "assessed delay events",
});

export const X1: ExpertCategory = {
  id: "X1",
  status: "gap",
  cases: [
    ...pair(
      "scope exception against an instruction",
      [
        all,
        statement("We have not assessed delay events after June.", {
          predicate: "assessed delay events after June",
          polarity: "negative",
          scope: { kind: "exception" },
        }),
      ],
      [
        all,
        statement("We have assessed delay events after June.", {
          predicate: "assessed delay events after June",
        }),
      ],
    ),
    ...pair(
      "instructed question never answered",
      [
        statement("We were instructed to value the variations.", {
          predicate: "instructed valuation of variations",
          subjectIds: ["entity-variations"],
        }),
        statement("The programme was reviewed.", {
          predicate: "programme review",
          subjectIds: ["entity-programme"],
        }),
      ],
      [],
    ),
  ],
};
