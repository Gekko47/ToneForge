/**
 * Which model compares statements, and which one may confirm what it found.
 *
 * A decision model compares them when there is one: it is quicker and cheaper, and its
 * answers do not change from run to run. The other model then gives the second opinion.
 */
import type { LlmProvider } from "../../../ai/providers/LlmProvider";
import type { ConfirmationContext } from "./confirmationPass";

export interface RoleModel {
  readonly provider: LlmProvider;
  readonly model: string;
}

export interface RelationRoles {
  readonly compares: RoleModel;
  /** Who confirms a finding of the comparing model, given the name it answered under. */
  confirming(answeredBy: string): Pick<ConfirmationContext, "provider" | "model" | "adjudicator">;
}

export function relationRoles(general: RoleModel, second: RoleModel | undefined): RelationRoles {
  const decides = second !== undefined && second.provider.answersQuestions === true;
  const compares = decides ? second : general;
  const other = decides ? general : second;
  return {
    compares,
    confirming: (answeredBy) => ({
      provider: other?.provider,
      model: other?.model ?? "",
      adjudicator: { provider: compares.provider.name, model: answeredBy },
    }),
  };
}
