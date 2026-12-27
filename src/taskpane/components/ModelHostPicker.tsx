import React, { useEffect, useRef, useState } from "react";
import { Dropdown, Field, Option } from "@fluentui/react-components";
import { createProviderGatewayClient, SessionTokenStore, type ModelHost } from "../../ai/gateway";
import type { ProviderConnection } from "../../core/domain/ProviderConnection";
import { logger } from "../../shared/utils/logger";

const ANY = "any";
const ANY_LABEL = "Any provider";

export interface ModelHostPickerProps {
  model: string;
  /** The chosen provider's short name, or undefined for any. */
  value: string | undefined;
  onChange: (host: string | undefined) => void;
  connection: ProviderConnection;
  gatewayOrigin: string;
}

const labelOf = ({ id, name }: ModelHost): string => `${name} (${id})`;

/**
 * Which of OpenRouter's providers may run the chosen model.
 *
 * The list is fetched when it is opened, because the model's name changes with each
 * key pressed in the field above. Closed, it shows the saved choice as it is stored.
 */
export function ModelHostPicker({
  model,
  value,
  onChange,
  connection,
  gatewayOrigin,
}: ModelHostPickerProps): React.ReactNode {
  const [loaded, setLoaded] = useState<{ model: string; hosts: ModelHost[] } | null>(null);
  const [phase, setPhase] = useState<"idle" | "loading" | "failed">("idle");
  const request = useRef<AbortController | null>(null);

  // A list for another model must not be offered for this one.
  useEffect(() => {
    setPhase("idle");
    return () => request.current?.abort();
  }, [model, connection.connectionId]);

  const hosts = loaded?.model === model ? loaded.hosts : [];

  async function load(): Promise<void> {
    if (loaded?.model === model || phase === "loading") return;
    const controller = new AbortController();
    request.current = controller;
    setPhase("loading");
    try {
      const client = createProviderGatewayClient({
        origin: gatewayOrigin,
        tokenStore: new SessionTokenStore(),
      });
      const found = await client.fetchModelHosts(connection, model, controller.signal);
      if (controller.signal.aborted) return;
      setLoaded({ model, hosts: found });
      setPhase("idle");
    } catch (caught: unknown) {
      if (controller.signal.aborted) return;
      logger.warn("The model's providers could not be loaded", {
        reason: caught instanceof Error ? caught.message : "unknown",
      });
      setPhase("failed");
    }
  }

  const chosen = hosts.find((host) => host.id === value);
  const shown = value === undefined ? ANY_LABEL : chosen === undefined ? value : labelOf(chosen);
  const offered =
    value === undefined || chosen !== undefined ? hosts : [{ id: value, name: value }, ...hosts];
  const hint =
    phase === "loading"
      ? "Loading providers…"
      : phase === "failed"
        ? "Providers could not be loaded. Close the list and open it to try again."
        : value === undefined
          ? "OpenRouter chooses who runs the model, fastest first."
          : "Text goes only to this provider. If it is busy, parts may go unchecked.";

  return (
    <Field label="Provider for this model" hint={hint}>
      <Dropdown
        value={shown}
        selectedOptions={[value ?? ANY]}
        onOpenChange={(_event, data) => {
          if (data.open) void load();
        }}
        onOptionSelect={(_event, data) => {
          if (data.optionValue !== undefined) {
            onChange(data.optionValue === ANY ? undefined : data.optionValue);
          }
        }}
      >
        <Option value={ANY}>{ANY_LABEL}</Option>
        {offered.map((host) => (
          <Option key={host.id} value={host.id} text={labelOf(host)}>
            {labelOf(host)}
          </Option>
        ))}
      </Dropdown>
    </Field>
  );
}
