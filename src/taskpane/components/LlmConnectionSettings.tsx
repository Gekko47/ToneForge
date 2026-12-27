import React from "react";
import type { PersistedState } from "../../core/state/persistence";
import type { LlmRole, LlmRoleBinding } from "../../core/domain/LlmRole";
import type { ProviderConnection } from "../../core/domain/ProviderConnection";
import { logger } from "../../shared/utils/logger";
import { removeRoleBinding, setReuseGeneral, setRoleBinding } from "../settings/llmRoles";
import { buildRoleConnectionViews, ROLE_LABELS } from "../settings/llmSettingsModel";
import { connectionForRole, effectiveGatewayOrigin } from "../settings/providerComposition";
import { createProviderGatewayClient, SessionTokenStore } from "../../ai/gateway";
import { RoleConnectionCard } from "./RoleConnectionCard";
import { DecisionFallbackPolicyControl } from "./DecisionFallbackPolicyControl";
import { DisclosurePanel } from "./common/DisclosurePanel";
import { RedactionSettingsSection } from "./RedactionSettingsSection";
import { useConfirmDialog } from "./common/ConfirmDialog";

export interface LlmConnectionSettingsProps {
  state: PersistedState;
  onStateChange: (next: PersistedState) => void;
}

/**
 * The AI tab of Settings: one connection, what may be sent, and an optional second model.
 *
 * Owns the persisted-state changes for connections; the cards own no state.
 */
export function LlmConnectionSettings({
  state,
  onStateChange,
}: LlmConnectionSettingsProps): React.ReactNode {
  const views = buildRoleConnectionViews(state);
  const generalBindingExists = state.llmRoleBindings?.general !== undefined;
  const gatewayOrigin = effectiveGatewayOrigin(state.settings);
  const { confirm, dialog } = useConfirmDialog();

  function updateBindings(
    mutate: (bindings: PersistedState["llmRoleBindings"]) => PersistedState["llmRoleBindings"],
  ): void {
    const next = mutate(state.llmRoleBindings);
    onStateChange({ ...state, llmRoleBindings: next });
  }

  function handleReuseGeneralChange(role: LlmRole, reuse: boolean): void {
    if (role !== "consistency_decision") return;
    try {
      updateBindings((bindings) => setReuseGeneral(bindings, reuse));
    } catch (caught: unknown) {
      // A reuse toggle with no general binding is a no-op rather than a crash.
      logger.warn("Could not set reuse-general", {
        reason: caught instanceof Error ? caught.message : "unknown",
      });
    }
  }

  function handleModelChange(role: LlmRole, model: string): void {
    const binding = state.llmRoleBindings?.[role];
    if (!binding) return;
    // An empty field means "use the provider's default model", which the schema
    // models as an absent `selectedModel`. Persisting `""` would fail `.min(1)`
    // and silently drop the user's choice, so the property is omitted instead.
    // A controlled freeform combobox also emits `""` when its selection is
    // cleared, so this path is reached without the user typing anything.
    //
    // The previous value is destructured out rather than overwritten: spreading
    // `...binding` first would leave the old model in place when the field is
    // cleared, and `exactOptionalPropertyTypes` forbids assigning `undefined`.
    const { selectedModel: _previous, ...rest } = binding;
    const trimmed = model.trim();
    const next: LlmRoleBinding = {
      ...rest,
      ...(trimmed.length > 0 ? { selectedModel: trimmed } : {}),
    };
    try {
      updateBindings((bindings) => setRoleBinding(bindings, next));
    } catch (caught: unknown) {
      logger.warn("Could not set role model", {
        reason: caught instanceof Error ? caught.message : "unknown",
      });
    }
  }

  function handleDisconnect(role: LlmRole): void {
    const binding = state.llmRoleBindings?.[role];
    if (!binding) return;
    const connectionId = binding.connectionId;
    const nextBindings = removeRoleBinding(state.llmRoleBindings, role);
    const current = state.providerConnections ?? {};
    // Delete the connection only when no remaining binding references it. A
    // decision binding with `reuseGeneral` resolves through the general binding,
    // so "referenced" is computed the same way `connectionForRole` resolves it —
    // otherwise disconnecting one role would delete a connection another shares.
    const stillReferenced = (["general", "consistency_decision"] as LlmRole[]).some(
      (other) => connectionForRole(other, nextBindings, current)?.connectionId === connectionId,
    );
    const nextConnections = { ...current };
    if (!stillReferenced) {
      delete nextConnections[connectionId];
    }
    onStateChange({
      ...state,
      llmRoleBindings: nextBindings,
      providerConnections: nextConnections,
    });
    // Best-effort gateway disconnect: the local state change stays synchronous so
    // the UI reflects the disconnect immediately, and a gateway failure is logged
    // rather than thrown.
    const connection = current[connectionId];
    if (connection !== undefined) {
      const client = createProviderGatewayClient({
        origin: gatewayOrigin,
        tokenStore: new SessionTokenStore(),
      });
      void client.disconnect(connection).catch((caught: unknown) => {
        logger.warn("Could not disconnect connection at the gateway", {
          reason: caught instanceof Error ? caught.message : "unknown",
        });
      });
    }
  }

  async function confirmDisconnect(role: LlmRole): Promise<void> {
    const confirmed = await confirm({
      title: `Disconnect ${ROLE_LABELS[role].title}?`,
      message:
        "Reviews that use it stop working until you connect again. You will need your API key.",
      confirmLabel: "Disconnect",
      danger: true,
    });
    if (confirmed) handleDisconnect(role);
  }

  function handleConnect(role: LlmRole, connection: ProviderConnection): void {
    try {
      // The connection is merged into `providerConnections` in the same
      // `onStateChange` call as the binding. `OpenRouterConnectionSettings`
      // persists the connection before calling back, so the `state` prop is stale
      // by the time this runs — setting only the binding would drop the
      // just-persisted connection.
      onStateChange({
        ...state,
        llmRoleBindings: setRoleBinding(state.llmRoleBindings, {
          role,
          provider: connection.provider,
          connectionId: connection.connectionId,
          reuseGeneral: false,
          ...(connection.selectedModel ? { selectedModel: connection.selectedModel } : {}),
        }),
        providerConnections: {
          ...(state.providerConnections ?? {}),
          [connection.connectionId]: connection,
        },
      });
    } catch (caught: unknown) {
      logger.warn("Could not bind role to connection", {
        reason: caught instanceof Error ? caught.message : "unknown",
      });
    }
  }

  function card(role: LlmRole): React.ReactNode {
    const view = views.find((entry) => entry.role === role);
    if (view === undefined) return null;
    return (
      <RoleConnectionCard
        role={role}
        binding={view.binding}
        connection={view.connection}
        configured={view.configured}
        generalBindingExists={generalBindingExists}
        gatewayOrigin={gatewayOrigin}
        onModelChange={(model) => handleModelChange(role, model)}
        onConnect={(connection) => handleConnect(role, connection)}
        onReuseGeneralChange={(reuse) => handleReuseGeneralChange(role, reuse)}
        onDisconnect={() => void confirmDisconnect(role)}
      />
    );
  }

  const secondModelSet = state.llmRoleBindings?.consistency_decision !== undefined;

  return (
    <div>
      {dialog}
      <h2>{ROLE_LABELS.general.title}</h2>
      {card("general")}
      <RedactionSettingsSection state={state} onChange={onStateChange} />
      <DisclosurePanel
        as="h2"
        title={`${ROLE_LABELS.consistency_decision.title} (optional)`}
        defaultOpen={secondModelSet}
      >
        {card("consistency_decision")}
        <DecisionFallbackPolicyControl
          value={state.settings.decisionFallbackPolicy}
          onChange={(next) =>
            onStateChange({
              ...state,
              settings: { ...state.settings, decisionFallbackPolicy: next },
            })
          }
        />
      </DisclosurePanel>
    </div>
  );
}
