import React, { useCallback, useEffect, useRef, useState } from "react";
import { useShellAnnouncementOnChange } from "../shell/announcementContext";
import { Button, Combobox, Field, Input, Option, OptionGroup } from "@fluentui/react-components";
import { createProviderGatewayClient, GatewayError, SessionTokenStore } from "../../ai/gateway";
import { resolveCatalogStatus } from "../../ai/gateway/modelCatalog";
import { env } from "../../core/config/env";
import type { ModelCatalog, ProviderConnection, ProviderId } from "../../core/domain/index";
import { logger } from "../../shared/utils/logger";
import {
  answersOnlyQuestions,
  cannotKeepFormat,
  isTestedModel,
  buildModelOptions,
  type ModelDropdownOption,
} from "../settings/settingsModel";
import { Notice } from "./common/Notice";

/** How each company writes a model's name, for a person who has to type one. */
const EXAMPLE_MODEL: Record<ProviderId, string> = {
  openrouter: "openai/gpt-oss-120b",
  openai: "gpt-6-luna",
  anthropic: "claude-opus-5-6",
  mock: "",
};

export interface ModelPickerProps {
  provider: ProviderId;
  value: string;
  /** `modelKind` is known only for a model in the provider's list. */
  onChange: (modelId: string, modelKind?: "decisions") => void;
  /** Whether a model that only answers set questions can be used here. */
  acceptsDecisionModels?: boolean;
  /** The connection to fetch the model catalog for. */
  connection: ProviderConnection | undefined;
  /** The gateway origin to use for model fetching. */
  gatewayOrigin: string;
}

function asOptions(options: ModelDropdownOption[]): React.ReactNode {
  return options.map((option) => (
    <Option key={option.key} value={option.key} title={option.detail}>
      {option.text}
    </Option>
  ));
}

/** Nothing at all when the group is empty. */
function asGroup(label: string, options: ModelDropdownOption[]): React.ReactNode {
  return options.length === 0 ? null : (
    <OptionGroup label={label}>{asOptions(options)}</OptionGroup>
  );
}

/**
 * Model selection, offered as the provider's list rather than a typed guess.
 *
 * A free-text model field asks the user to know a provider's internal model
 * identifiers and gives them no way to know whether the one they typed exists.
 * The gateway already exposes `GET /v1/connections/:id/models` for every
 * provider it brokers, so the list is fetched from the same source that will
 * serve the request and offered as a searchable combo box.
 *
 * The Fluent v9 Combobox does not filter its own options — it shows every
 * child `Option` regardless of input. We filter `options` by the current
 * `value` (a case-insensitive substring match against the option text *and*
 * the model id) before passing them as children, so typing `haiku` narrows the
 * list to `claude-3-haiku-20240307`. Matching the id as well as the display
 * name matters because selecting an option sets `value` to the model id, not
 * the display name: without it, a selected model would filter itself out and
 * the list would read "0 model(s) available". The Combobox is `freeform`, so a
 * non-matching typed value is still accepted and persisted.
 *
 * `autoComplete="off"` is deliberate: it disables the browser's native
 * autofill dropdown, which would otherwise stack a second suggestion list on
 * top of our filtered one.
 *
 * The ResizeObserver feedback loop that used to fire while filtering is fixed
 * once for the whole pane by `PositioningConfigurationProvider` in
 * `FluentV9Provider.tsx`, not per component here — every Fluent popup in the
 * pane (this Combobox and the six Dropdowns) shares the same positioning
 * configuration.
 *
 * The catalog is a convenience, not a gate. When it is unavailable — an
 * unreachable provider, an expired list, a deployment-managed credential with
 * no browsable catalog, or a connection the gateway no longer knows — the
 * component falls back to a plain manual input rather than blocking
 * configuration entirely.
 */
export default function ModelPicker({
  provider,
  value,
  onChange,
  acceptsDecisionModels = false,
  connection,
  gatewayOrigin,
}: ModelPickerProps): React.ReactNode {
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  // A connection the gateway no longer knows is a different failure from a
  // transient one: no amount of retrying will produce a list, so the picker
  // says "reconnect" instead of offering a retry that cannot succeed.
  const [unknownConnection, setUnknownConnection] = useState(false);
  const [catalog, setCatalog] = useState<ModelCatalog | null>(null);
  // The gateway client and its session token are created here and discarded on
  // unmount so they cannot outlive the pane.
  const session = useRef<{ client: ReturnType<typeof createProviderGatewayClient> } | null>(null);
  // The connection id of the most recent catalog request. A response whose id
  // no longer matches was superseded by a newer connection and is discarded.
  const catalogConnectionId = useRef<string | undefined>(undefined);
  // The latest connection, read inside `refresh` so that callback can stay
  // referentially stable: a parent that rebuilds the connection object on every
  // render must not retrigger the fetch effect.
  const connectionRef = useRef(connection);
  connectionRef.current = connection;
  const connectionId = connection?.connectionId;

  const client = useCallback((): ReturnType<typeof createProviderGatewayClient> => {
    if (session.current === null) {
      session.current = {
        client: createProviderGatewayClient({
          origin: gatewayOrigin || env.LLM_BROKER_URL || "",
          tokenStore: new SessionTokenStore(),
        }),
      };
    }
    return session.current.client;
  }, [gatewayOrigin]);

  useEffect(
    () => () => {
      session.current = null;
    },
    [],
  );

  const refresh = useCallback(async (): Promise<void> => {
    const active = connectionRef.current;
    if (active === undefined) return;
    // Claim the request before awaiting, so a response that lands after the
    // connection changed can be recognised as stale and dropped.
    const requestConnectionId = active.connectionId;
    catalogConnectionId.current = requestConnectionId;
    // Clear the catalog only when starting a fetch for a *different* connection,
    // so a stale list from the previous connection is never shown while loading.
    // A failed refresh for the same connection preserves the existing catalog.
    setCatalog((prev) => (prev?.connectionId === requestConnectionId ? prev : null));
    setLoading(true);
    setFailed(false);
    setUnknownConnection(false);
    try {
      const fetched = await client().fetchModelCatalog(active);
      // Discard the response if the active connection has changed since this
      // request started — offering models from another connection would be
      // worse than offering none.
      if (catalogConnectionId.current !== requestConnectionId) {
        return;
      }
      setCatalog(fetched);
      setFailed(false);
    } catch (error: unknown) {
      // Only update error state if this is still the active connection.
      if (catalogConnectionId.current === requestConnectionId) {
        logger.warn("Model catalog could not be loaded", {
          errorMessage: error instanceof Error ? error.message : String(error),
        });
        // Preserve the existing catalog on a same-connection failure; clear only
        // when it belongs to a different connection.
        setCatalog((prev) => (prev?.connectionId === requestConnectionId ? prev : null));
        setFailed(true);
        setUnknownConnection(error instanceof GatewayError && error.kind === "unknownConnection");
      }
    } finally {
      if (catalogConnectionId.current === requestConnectionId) {
        setLoading(false);
      }
    }
  }, [client]);

  // Refetch whenever the connection changes. A list belonging to the previous
  // credential must never be shown against the new one.
  useEffect(() => {
    void refresh();
  }, [refresh, connectionId]);

  const status = resolveCatalogStatus({
    loading,
    offline: false,
    failed,
    catalog,
    now: new Date(),
  });
  useShellAnnouncementOnChange(
    status === "stale" ? "The model list is out of date. Refresh it before choosing." : null,
  );
  const isDecisionModel = (id: string): boolean =>
    catalog?.models.some((model) => model.id === id && answersOnlyQuestions(model)) === true;
  const options = buildModelOptions(
    (catalog?.models ?? []).filter(
      (model) => acceptsDecisionModels || !answersOnlyQuestions(model),
    ),
  );
  const choose = (id: string): void => {
    if (isDecisionModel(id.trim())) onChange(id, "decisions");
    else onChange(id);
  };
  const isTested = ({ key }: ModelDropdownOption): boolean => isTestedModel(provider, key);
  const chosen = catalog?.models.find(({ id }) => id === value.trim());
  const showList = catalog !== null && options.length > 0;

  if (provider === "mock") {
    return (
      <p className="tf-sub" data-testid="model-picker-na">
        The offline test model has nothing to choose.
      </p>
    );
  }

  if (connection === undefined) {
    return (
      <Field label="Model" hint="Type the model name.">
        <Input
          value={value}
          onChange={(_event, data) => onChange(data.value)}
          placeholder={EXAMPLE_MODEL[provider]}
        />
      </Field>
    );
  }

  if (!showList) {
    return (
      <div data-testid="model-picker-manual">
        {unknownConnection ? (
          <Notice intent="warning">
            This connection has expired. Disconnect, then connect again.
          </Notice>
        ) : null}
        <Field
          label="Model"
          hint={
            status === "loading" ? "Loading models…" : "No list was returned. Type the model name."
          }
        >
          <Input
            value={value}
            onChange={(_event, data) => onChange(data.value)}
            placeholder={EXAMPLE_MODEL[provider]}
          />
        </Field>
        <div className="tf-settings-actions">
          <Button onClick={() => void refresh()} disabled={loading}>
            {status === "stale" ? "Reload model list" : "Load model list"}
          </Button>
        </div>
      </div>
    );
  }

  const query = value.trim().toLowerCase();
  // Filter only while the user is typing (query is non-empty and does not exactly
  // match an option key). When value exactly matches an option key (i.e. a model
  // was selected), show the full list so the user can see all available models.
  const isTyping = query.length > 0 && !options.some((option) => option.key === value);
  const filtered = isTyping
    ? options.filter(
        (option) =>
          option.text.toLowerCase().includes(query) || option.key.toLowerCase().includes(query),
      )
    : options;

  return (
    <div data-testid="model-picker-list">
      <Field label="Model">
        <Combobox
          value={value}
          selectedOptions={value ? [value] : []}
          freeform
          autoComplete="off"
          placeholder="Select or type a model"
          onChange={(event) => {
            const target = event.target as HTMLInputElement;
            choose(target.value);
          }}
          onOptionSelect={(_event, data) => {
            if (data.optionValue) choose(data.optionValue);
          }}
        >
          {acceptsDecisionModels ? (
            <>
              {asGroup("Tested with ToneForge", filtered.filter(isTested))}
              {asGroup(
                "Decision models",
                filtered.filter((option) => isDecisionModel(option.key) && !isTested(option)),
              )}
              {asGroup(
                "Other models",
                filtered.filter((option) => !isDecisionModel(option.key) && !isTested(option)),
              )}
            </>
          ) : filtered.some(isTested) ? (
            <>
              {asGroup("Tested with ToneForge", filtered.filter(isTested))}
              {asGroup(
                "Other models",
                filtered.filter((option) => !isTested(option)),
              )}
            </>
          ) : (
            asOptions(filtered)
          )}
        </Combobox>
      </Field>
      {!acceptsDecisionModels && isDecisionModel(value.trim()) ? (
        <Notice intent="warning">
          This model only answers set questions. Choose another here, or use it as the second model.
        </Notice>
      ) : null}
      {chosen !== undefined && cannotKeepFormat(provider, chosen) ? (
        <Notice intent="warning">
          This model cannot promise answers in the form ToneForge reads. Choose another.
        </Notice>
      ) : null}
      {filtered.length === 0 ? <p className="tf-sub">No models match your search.</p> : null}
      <p className="tf-settings-note">
        {value.trim().length === 0
          ? `Choose one of ${options.length} before you review.`
          : `${options.length} available.`}
      </p>
      <div className="tf-settings-actions">
        <Button onClick={() => void refresh()} disabled={loading}>
          Refresh model list
        </Button>
      </div>
      {status === "stale" ? (
        <Notice intent="warning">The model list is out of date. Refresh it before choosing.</Notice>
      ) : null}
    </div>
  );
}
