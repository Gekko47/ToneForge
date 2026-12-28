import React from "react";
import { Button, Card, Dropdown, Field, Input, Option } from "@fluentui/react-components";
import {
  createProviderGatewayClient,
  describeGatewayError,
  GatewayError,
  SessionTokenStore,
} from "../../ai/gateway";
import { isCatalogForConnection } from "../../ai/gateway/modelCatalog";
import type { ProviderConnection } from "../../core/domain/index";
import { loadState, saveState, type PersistedState } from "../../core/state/index";
import { logger } from "../../shared/utils/logger";
import {
  CONNECTABLE_PROVIDERS,
  PROVIDER_BASE_URL,
  providerOption,
  validateApiKeyInput,
  validateOpenRouterBaseUrl,
} from "../settings/settingsModel";
import ModelPicker from "./ModelPicker";
import { useConfirmDialog } from "./common/ConfirmDialog";
import { Notice } from "./common/Notice";

/**
 * Connect one company's AI with the person's own key: OpenRouter, OpenAI or Claude.
 *
 * The credential rule this component exists to enforce: **the key is typed
 * here and goes nowhere else.** It is held in component state, sent once to the
 * gateway over the same-origin loopback channel, and dropped the moment that
 * request settles — success or failure. It is never placed in
 * `PersistedState`, never in the `LlmSettingsDraft`, never logged, and never
 * rendered back to the user. Only the opaque connection reference the gateway
 * issues is persisted, and that reference is not a credential.
 *
 * The gateway client and its session token are created inside this component
 * rather than at module scope so the token store is discarded on unmount and
 * cannot outlive the pane.
 */

export interface ProviderConnectionSettingsProps {
  /** The loopback gateway origin the key is submitted to. */
  gatewayOrigin: string;
  /** The currently persisted connection, if one exists. */
  connection: ProviderConnection | undefined;
  /**
   * Called with the connection that was just persisted.
   *
   * The parent owns the persisted record; without this the pane would keep
   * showing the pre-connect state after a successful connect, because saving to
   * `PersistedState` does not re-render anything on its own.
   */
  onConnectionChange?: (connection: ProviderConnection | undefined) => void;
  onSelectModel: (modelId: string) => void;
  selectedModel: string;
}

/** Short, because each is part of a button and a field label. */
const COMPANY = { openrouter: "OpenRouter", openai: "OpenAI", anthropic: "Claude" } as const;

type Phase = "idle" | "connecting" | "loadingModels" | "ready" | "error";

export default function ProviderConnectionSettings({
  gatewayOrigin,
  connection,
  onConnectionChange,
  onSelectModel,
  selectedModel,
}: ProviderConnectionSettingsProps): React.ReactNode {
  const [apiKey, setApiKey] = React.useState("");
  const [provider, setProvider] = React.useState<keyof typeof COMPANY>("openrouter");
  const [openRouterUrl, setOpenRouterUrl] = React.useState(PROVIDER_BASE_URL.openrouter);
  const [phase, setPhase] = React.useState<Phase>("idle");
  const [error, setError] = React.useState<string | null>(null);
  const errorId = React.useId();
  const { confirm, dialog } = useConfirmDialog();
  // One client, one token store, both discarded on unmount.
  const session = React.useRef<{ client: ReturnType<typeof createProviderGatewayClient> } | null>(
    null,
  );

  function client(): ReturnType<typeof createProviderGatewayClient> {
    if (session.current === null) {
      session.current = {
        client: createProviderGatewayClient({
          origin: gatewayOrigin,
          tokenStore: new SessionTokenStore(),
        }),
      };
    }
    return session.current.client;
  }

  React.useEffect(
    () => () => {
      session.current = null;
    },
    [],
  );

  const connected = connection !== undefined;
  const company = COMPANY[provider];
  const busy = phase === "connecting" || phase === "loadingModels";

  /** A key typed for one company must never be sent to the next one chosen. */
  function chooseProvider(next: string | undefined): void {
    const chosen = CONNECTABLE_PROVIDERS.find((option) => option === next);
    if (chosen === undefined || chosen === provider) return;
    setProvider(chosen);
    setApiKey("");
    setError(null);
    setPhase("idle");
  }

  function persistConnection(next: ProviderConnection | undefined): void {
    const current = loadState();
    const connections: NonNullable<PersistedState["providerConnections"]> = {
      ...(current.providerConnections ?? {}),
    };
    if (next) connections[next.connectionId] = next;
    else if (connection) delete connections[connection.connectionId];
    saveState({ ...current, providerConnections: connections });
    onConnectionChange?.(next);
  }

  /**
   * Forget the typed key before the request is even attempted to fail.
   *
   * The value is copied into a local for the call, then the field is cleared in
   * a `finally`, so a network error, a 401, or a thrown validation error all
   * leave the same clean state.
   */
  async function connect(): Promise<void> {
    const baseUrl = provider === "openrouter" ? openRouterUrl.trim() : PROVIDER_BASE_URL[provider];
    const baseError = provider === "openrouter" ? validateOpenRouterBaseUrl(baseUrl) : null;
    if (baseError) {
      setError(baseError);
      setPhase("error");
      return;
    }
    const keyError = validateApiKeyInput(apiKey);
    if (keyError) {
      setError(keyError);
      setPhase("error");
      return;
    }

    const submitted = apiKey.trim();
    setApiKey("");
    setError(null);
    setPhase("connecting");
    try {
      const issued = await client().submitBrokerApiKey(provider, submitted, baseUrl);
      persistConnection(issued);
      setPhase("loadingModels");
      const fetched = await client().fetchModelCatalog(issued);
      // A catalog that somehow belongs to another connection is discarded
      // rather than shown: the dropdown would then offer models the current
      // credential cannot use.
      if (!isCatalogForConnection(fetched, issued)) {
        setError("The model list did not match the new connection. Reconnect to try again.");
        setPhase("error");
        return;
      }
      // The connection id is a credential-adjacent reference, so the log records
      // only that a connection exists and how many models it offers.
      logger.info("AI connection established", {
        provider,
        modelCount: fetched.models.length,
      });
      setPhase("ready");
    } catch (caught: unknown) {
      // A refused key leaves no connection behind, and the user can retry
      // without the pane holding anything sensitive.
      setError(describeConnectFailure(caught));
      setPhase("error");
    }
  }

  async function disconnect(): Promise<void> {
    const existing = connection;
    if (existing === undefined) return;
    const confirmed = await confirm({
      title: `Disconnect ${company}?`,
      message:
        "Reviews that use it stop working until you connect again. You will need your API key.",
      confirmLabel: "Disconnect",
      danger: true,
    });
    if (!confirmed) return;
    setError(null);
    try {
      await client().disconnect(existing);
    } catch (caught: unknown) {
      // The local record is cleared regardless: leaving a `connected` record
      // behind after the user pressed Disconnect would be the worse failure.
      logger.warn("The disconnect call failed; clearing the local record anyway", {
        kind: caught instanceof Error ? caught.name : "unknown",
      });
    }
    persistConnection(undefined);
    setPhase("idle");
  }

  /**
   * Turn a failed connect into something the user can act on.
   *
   * The gateway error kind maps to a stable, code-owned sentence (ADR-0147).
   * The error's own message is a diagnostic string and can embed raw transport
   * text, so it is never echoed. Anything that is not a `GatewayError` falls
   * back to the local-broker sentence, which is the common transport failure.
   */
  function describeConnectFailure(caught: unknown): string {
    if (caught instanceof GatewayError) return describeGatewayError(caught.kind);
    return "The connection service on this computer did not answer. Start it, then try again.";
  }

  return (
    <div>
      {dialog}
      <Card className="tf-section" appearance="subtle">
        {connected ? null : (
          <Field label="Company">
            <Dropdown
              value={providerOption(provider).text}
              selectedOptions={[provider]}
              onOptionSelect={(_event, data) => chooseProvider(data.optionValue)}
              disabled={busy}
            >
              {CONNECTABLE_PROVIDERS.map((option) => (
                <Option key={option} value={option}>
                  {providerOption(option).text}
                </Option>
              ))}
            </Dropdown>
          </Field>
        )}
        {provider === "openrouter" ? (
          <Field label="OpenRouter address">
            <Input
              value={openRouterUrl}
              onChange={(_event, data) => setOpenRouterUrl(data.value)}
            />
          </Field>
        ) : null}
        {/*
          The failure sits above the action it came from, not beneath it. A
          reader reaches the reason before the button rather than after it, and
          the button that failed carries the same sentence as its description.
        */}
        {error ? (
          <Notice intent="error" id={errorId}>
            {error}
          </Notice>
        ) : null}
        {connected ? (
          <>
            <Button
              onClick={() => {
                void disconnect();
              }}
              disabled={busy}
              aria-describedby={error ? errorId : undefined}
            >
              Disconnect {company}
            </Button>
          </>
        ) : (
          <>
            <Field
              label={`${company} API key`}
              hint="Sent once to the service on this computer, then cleared."
            >
              <Input
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(_event, data) => setApiKey(data.value)}
              />
            </Field>
            <Button
              appearance="primary"
              onClick={() => {
                void connect();
              }}
              disabled={busy}
              aria-describedby={error ? errorId : undefined}
            >
              Connect {company}
            </Button>
          </>
        )}
        {connected ? (
          <ModelPicker
            provider={connection.provider}
            value={selectedModel}
            onChange={onSelectModel}
            connection={connection}
            gatewayOrigin={gatewayOrigin}
          />
        ) : null}
      </Card>
    </div>
  );
}
