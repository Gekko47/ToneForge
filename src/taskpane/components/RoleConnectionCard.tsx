import React from "react";
import { Button, Switch } from "@fluentui/react-components";
import type { LlmRole, LlmRoleBinding } from "../../core/domain/LlmRole";
import type { ProviderConnection } from "../../core/domain/ProviderConnection";
import { ConnectionTestButton } from "./ConnectionTestButton";
import { ModelHostPicker } from "./ModelHostPicker";
import ModelPicker from "./ModelPicker";
import ProviderConnectionSettings from "./ProviderConnectionSettings";
import { ROLE_LABELS } from "../settings/llmSettingsModel";
import { Notice } from "./common/Notice";

/** Provider names as their makers write them. */
const PROVIDER_NAME: Record<ProviderConnection["provider"], string> = {
  mock: "the offline test model",
  openrouter: "OpenRouter",
  openai: "OpenAI",
  anthropic: "Claude (Anthropic)",
};

export interface RoleConnectionCardProps {
  role: LlmRole;
  binding: LlmRoleBinding | undefined;
  connection: ProviderConnection | undefined;
  /** Effective runtime usability, including refusal and gateway-origin checks. */
  configured: boolean;
  generalBindingExists: boolean;
  gatewayOrigin: string;
  onModelChange: (model: string, modelKind?: "decisions") => void;
  onModelHostChange: (host: string | undefined) => void;
  onConnect: (connection: ProviderConnection) => void;
  onReuseGeneralChange: (reuse: boolean) => void;
  onDisconnect: () => void;
}

/**
 * Presentational card for a single LLM role's connection.
 *
 * Shows the connection's status, model and test button. The second model can
 * share the first connection. All mutations are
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
  onModelHostChange,
  onConnect,
  onReuseGeneralChange,
  onDisconnect,
}: RoleConnectionCardProps): React.ReactNode {
  const label = ROLE_LABELS[role];
  const canReuseGeneral = role === "consistency_decision" && generalBindingExists;
  // The toggle is shown whenever the decision role has a binding to hold the
  // flag, even if its connection is missing or disconnected — otherwise a stale
  // binding could not be switched to reuse the general connection. With no
  // binding there is no record to hold the flag, so one button makes it instead.
  const showReuseToggle = canReuseGeneral && binding !== undefined;

  return (
    <section className="tf-settings-section" aria-label={label.title}>
      <p className="tf-sub">{label.description}</p>
      {configured && connection !== undefined ? (
        <>
          <Notice intent="success">
            Connected to {PROVIDER_NAME[connection.provider]},{" "}
            {binding?.selectedModel ?? connection.selectedModel ?? "no model chosen yet"}
          </Notice>
          <ConnectionTestButton connection={connection} gatewayOrigin={gatewayOrigin} />
          {showReuseToggle ? (
            <Switch
              label="Use the first connection with a different model"
              checked={binding?.reuseGeneral === true}
              onChange={(_event, data) => onReuseGeneralChange(data.checked)}
            />
          ) : null}
          <ModelPicker
            provider={connection.provider}
            value={binding?.selectedModel ?? ""}
            onChange={onModelChange}
            acceptsDecisionModels={role === "consistency_decision"}
            connection={connection}
            gatewayOrigin={gatewayOrigin}
          />
          {connection.provider === "openrouter" && binding?.selectedModel !== undefined ? (
            <ModelHostPicker
              model={binding.selectedModel}
              value={binding.modelHost}
              onChange={onModelHostChange}
              connection={connection}
              gatewayOrigin={gatewayOrigin}
            />
          ) : null}
          <Button onClick={onDisconnect}>Disconnect</Button>
        </>
      ) : (
        <>
          {showReuseToggle ? (
            <Switch
              label="Use the first connection with a different model"
              checked={binding?.reuseGeneral === true}
              onChange={(_event, data) => onReuseGeneralChange(data.checked)}
            />
          ) : null}
          {canReuseGeneral && binding === undefined ? (
            <Button onClick={() => onReuseGeneralChange(true)}>Use the first connection</Button>
          ) : null}
          <ProviderConnectionSettings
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
