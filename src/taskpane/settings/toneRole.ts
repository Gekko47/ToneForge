/**
 * Which connected model reads Tone, and which others Substance's text also goes to.
 *
 * A decision model bound as the second model reads it when there is one, because it is
 * quicker, cheaper and answers the same way each time. Otherwise the first model does.
 * Tone's own consent still applies, and the name given here is the one shown before Send.
 */
import type { LlmProvider } from "../../ai/providers/LlmProvider";
import type { LlmRole } from "../../core/domain/LlmRole";
import type { PersistedState } from "../../core/state/persistence";
import {
  decisionModelFromState,
  decisionProviderFromState,
  effectiveRoleConnection,
  generalModelFromState,
  generalProviderFromState,
  generalProviderNameFromState,
  isGeneralRoleConfigured,
} from "./providerComposition";
import { providerLabel } from "./settingsModel";

export interface ToneRole {
  readonly role: LlmRole;
  readonly configured: boolean;
  readonly providerName: string;
  readonly model: string;
}

function secondConnection(state: PersistedState): { provider: string; model: string } | undefined {
  const bindings = state.llmRoleBindings;
  if (bindings?.consistency_decision === undefined) return undefined;
  const { usable, connection } = effectiveRoleConnection(
    "consistency_decision",
    state.settings,
    bindings,
    state.providerConnections,
  );
  return usable && connection !== undefined
    ? { provider: connection.provider, model: decisionModelFromState(state) ?? "" }
    : undefined;
}

/** Every model a Substance review sends text to, as named before Send. */
export function substanceModelsFromState(state: PersistedState): string {
  const general = generalModelFromState(state) ?? "";
  const second = secondConnection(state);
  if (second === undefined) return general;
  const { provider, model } = second;
  if (provider !== generalProviderNameFromState(state)) {
    return `${general} and ${providerLabel(provider)} · ${model}`.trim();
  }
  return model === "" || model === general ? general : `${general} and ${model}`;
}

export function toneRoleFromState(state: PersistedState): ToneRole {
  if (state.llmRoleBindings?.consistency_decision?.modelKind === "decisions") {
    const second = secondConnection(state);
    if (second !== undefined) {
      return {
        role: "consistency_decision",
        configured: true,
        providerName: second.provider,
        model: second.model,
      };
    }
  }
  return {
    role: "general",
    configured: isGeneralRoleConfigured(state),
    providerName: generalProviderNameFromState(state),
    model: generalModelFromState(state) ?? "",
  };
}

export function toneProviderFromState(state: PersistedState): LlmProvider | undefined {
  return toneRoleFromState(state).role === "general"
    ? generalProviderFromState(state)
    : decisionProviderFromState(state);
}
