/**
 * Pure model for the LLM role connections UI.
 *
 * Types and helpers that operate on `PersistedState` to build and validate
 * the role connection view. No React, no persistence — just data functions.
 */
import type { PersistedState } from "../../core/state/persistence";
import {
  DEFAULT_ROLE_PURPOSE,
  type DecisionFallbackPolicy,
  type LlmPurpose,
  type LlmRole,
  type LlmRoleBinding,
} from "../../core/domain/LlmRole";
import type { ProviderConnection } from "../../core/domain/ProviderConnection";
import { connectionsById } from "./llmRoles";
import { effectiveRoleConnection } from "./providerComposition";
import { CONTROL_LABEL } from "../../shared/utils/controlLabels";

export interface RoleConnectionView {
  role: LlmRole;
  binding: LlmRoleBinding | undefined;
  connection: ProviderConnection | undefined;
  purpose: LlmPurpose;
  reuseGeneral: boolean;
  configured: boolean;
}

/**
 * Build the view state for both LLM roles from persisted state.
 *
 * Uses `effectiveRoleConnection` to resolve the effective connection, which
 * honours the `reuseGeneral` toggle on the decision role.
 */
export function buildRoleConnectionViews(state: PersistedState): RoleConnectionView[] {
  const bindings = state.llmRoleBindings;
  const connections = connectionsById(state.providerConnections);
  const roles: LlmRole[] = ["general", "consistency_decision"];
  return roles.map((role) => {
    const binding = bindings?.[role];
    const runtime = effectiveRoleConnection(role, state.settings, bindings, connections);
    return {
      role,
      binding,
      connection: runtime.connection,
      purpose: binding?.purpose ?? DEFAULT_ROLE_PURPOSE[role],
      reuseGeneral: role === "consistency_decision" && binding?.reuseGeneral === true,
      configured: binding !== undefined && runtime.usable,
    };
  });
}

export const FALLBACK_POLICY_OPTIONS: {
  key: DecisionFallbackPolicy;
  text: string;
  detail: string;
}[] = [
  {
    key: "unresolved",
    text: "Report as unresolved",
    detail: "Ambiguous candidates stay unresolved; deterministic results still stand.",
  },
  {
    key: "general_model",
    text: "Use general model",
    detail: "General model adjudicates; degraded, needs its own connection.",
  },
];

export function fallbackPolicyDescription(policy: DecisionFallbackPolicy): string {
  return FALLBACK_POLICY_OPTIONS.find((o) => o.key === policy)?.detail ?? "";
}

export const ROLE_LABELS: Record<LlmRole, { title: string; description: string }> = {
  general: {
    title: CONTROL_LABEL.generalLlm,
    description: "Primary model for semantic review and consistency extraction.",
  },
  consistency_decision: {
    title: CONTROL_LABEL.consistencyDecisionLlm,
    description: "Adjudicates ambiguity the deterministic engine cannot resolve.",
  },
};
