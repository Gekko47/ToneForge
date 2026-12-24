/** X5 reasoning chain. The conclusion is linked to its finding (Batch 53). */
import { pair, statement, type ExpertCategory } from "./kit";

export const X5: ExpertCategory = {
  id: "X5",
  status: "supported",
  cases: pair(
    "opinion that does not follow from its findings",
    [
      statement("The crane was idle throughout March.", {
        predicate: "crane availability finding",
        ref: "finding",
        subjectIds: ["entity-crane"],
      }),
      statement("Crane shortage therefore drove the March delay.", {
        claimClass: "EXPERT_OPINION",
        predicate: "cause of the March delay",
        links: [{ type: "derived_from", target: "finding" }],
      }),
    ],
    [],
  ),
};
