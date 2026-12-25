import React from "react";
import { Button, MessageBar, Switch } from "@fluentui/react-components";
import type { LlmRole, LlmRoleBinding } from "../../core/domain/LlmRole";
import type { ProviderConnection } from "../../core/domain/ProviderConnection";
import { ConnectionTestButton } from "./ConnectionTestButton";
import ModelPicker from "./ModelPicker";
import OpenRouterConnectionSettings from "./OpenRouterConnectionSettings";
import { ROLE_LABELS } from "../settings/llmSettingsModel";
import { CONTROL_LABEL } from "../../shared/utils/controlLabels";

export interface RoleConnectionCardProps {
  role: LlmRole;
  binding: LlmRoleBinding | undefined;
  connection: ProviderConnection | undefined;
  /** Effective runtime usability, including refusal and gateway-origin checks. */
  configured: boolean;
  generalBindingExists: boolean;
  gatewayOrigin: string;
  onModelChange: (model: string) => void;
  onConnect: (connection: ProviderConnection) => void;
  onReuseGeneralChange: (reuse: boolean) => void;
  onDisconnect: () => void;
}

/**
 * Presentational card for a single LLM role's connection.
 *
 * Shows the role's connection status, model, and test button. For the
 * decision role, offers the reuse-general toggle. All mutations are
 * delegated to callbacks — this component owns no state.
 */
export function RoleConnectionCard({
  role,
  binding,
  connection,
  configured,
  generalBindingExists,
  gatewayOrigin,
  onModelChange,
  onConnect,
  onReuseGeneralChange,
  onDisconnect,
}: RoleConnectionCardProps): React.ReactNode {
  const label = ROLE_LABELS[role];
  const missingConnectionMessage =
    role === "general"
      ? `${CONTROL_LABEL.connectOpenRouter} to enable Semantic Review and consistency extraction.`
      : `${CONTROL_LABEL.connectOpenRouter} to enable consistency adjudication.`;
  const canReuseGeneral = role === "consistency_decision" && generalBindingExists;
  // The toggle is shown whenever the decision role has a binding to hold the
  // flag, even if its connection is missing or disconnected — otherwise a stale
  // binding could not be switched to reuse the general connection. With no
  // binding there is no record to hold `reuseGeneral`, so the toggle is omitted.
  const showReuseToggle = canReuseGeneral && binding !== undefined;

  return (
    <section className="tf-settings-section tf-role-connection-card" aria-label={label.title}>
      <h3 className="tf-role-title">{label.title}</h3>
      <p className="tf-sub">{label.description}</p>
      {configured && connection !== undefined ? (
        <>
          <MessageBar intent="success">
            Connected — {connection.provider} ·{" "}
            {binding?.selectedModel ?? connection.selectedModel ?? "default model"}
          </MessageBar>
          <ConnectionTestButton connection={connection} gatewayOrigin={gatewayOrigin} />
          {showReuseToggle ? (
            <Switch
              label="Reuse general connection (different model)"
              checked={binding?.reuseGeneral === true}
              onChange={(_event, data) => onReuseGeneralChange(data.checked)}
            />
          ) : null}
          <ModelPicker
            provider={connection.provider}
            value={binding?.selectedModel ?? ""}
            onChange={onModelChange}
            connection={connection}
            gatewayOrigin={gatewayOrigin}
          />
          <Button onClick={onDisconnect}>Disconnect</Button>
        </>
      ) : (
        <>
          <MessageBar intent="info">{missingConnectionMessage}</MessageBar>
          {showReuseToggle ? (
            <Switch
              label="Reuse general connection (different model)"
              checked={binding?.reuseGeneral === true}
              onChange={(_event, data) => onReuseGeneralChange(data.checked)}
            />
          ) : null}
          {/*
            ponytail: seam for a future provider dropdown. This is the single
            point where a provider selector with preset URLs and config flows
            will be inserted — the card renders the connection settings for the
            chosen provider here, so a `provider` prop can later select between
            OpenRouter / OpenAI / Anthropic connection wizards without touching
            the rest of the card.
          */}
          <OpenRouterConnectionSettings
            gatewayOrigin={gatewayOrigin}
            connection={undefined}
            onConnectionChange={(conn) => {
              if (conn) onConnect(conn);
            }}
            onSelectModel={onModelChange}
            selectedModel=""
          />
        </>
      )}
    </section>
  );
}
