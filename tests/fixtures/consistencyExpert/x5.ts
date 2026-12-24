/** X5 reasoning chain. Left open until claim links exist (Batch 53). */
import { pair, statement, type ExpertCategory } from "./kit";

export const X5: ExpertCategory = {
  id: "X5",
  status: "gap",
  cases: pair(
    "opinion that does not follow from its findings",
    [
      statement("The crane was idle throughout March.", {
        predicate: "crane availability finding",
        subjectIds: ["entity-crane"],
      }),
      statement("Crane shortage therefore drove the March delay.", {
        claimClass: "EXPERT_OPINION",
        predicate: "cause of the March delay",
      }),
    ],
    [],
  ),
};
