/** X6 opinion and qualification consistency. */
import { pair, statement, type ExpertCategory } from "./kit";

const caused = (text: string, extra: Record<string, unknown>) =>
  statement(text, {
    claimClass: "EXPERT_OPINION",
    predicate: "flooding caused the delay",
    ...extra,
  });

export const X6: ExpertCategory = {
  id: "X6",
  status: "gap",
  cases: pair(
    "summary drops a limitation and reverses",
    [
      caused("Flooding caused the delay.", { assertionStrength: "definitive" }),
      caused("Flooding did not cause the delay.", { polarity: "negative" }),
    ],
    [
      caused("Flooding caused the delay.", { assertionStrength: "definitive" }),
      caused("The delay was caused by flooding.", { assertionStrength: "definitive" }),
    ],
  ),
};
