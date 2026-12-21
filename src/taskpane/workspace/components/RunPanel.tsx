/**
 * The one AI run panel (§3.4).
 *
 * It shows the destination, scope and exclusions before an affirmative Send,
 * grants the persisted feature flag inline (through the page's callback, which
 * uses the one consent writer), and never renders an unchecked box that lets a
 * run start and compare nothing. No copy uses the word "unredacted".
 */
import React from "react";
import { Button, Switch } from "@fluentui/react-components";
import { aiFeatureDescriptor } from "../../settings/aiFeatureDisclosure";
import type { RunPanelModel } from "../runPanelModel";

type RunFeature = Parameters<typeof aiFeatureDescriptor>[0];

export interface RunPanelProps {
  feature: RunFeature;
  model: RunPanelModel;
  onAllow: () => void;
  onSend: () => void;
  onConnect: () => void;
  onManage: () => void;
  onCancel: () => void;
  /** Progress surface for an active run; the page injects the existing one. */
  progress?: React.ReactNode | undefined;
}

export default function RunPanel({
  feature,
  model,
  onAllow,
  onSend,
  onConnect,
  onManage,
  onCancel,
  progress,
}: RunPanelProps): React.ReactNode {
  const descriptor = aiFeatureDescriptor(feature);
  const showDisclosure = model.phase === "ready" || model.phase === "running";
  const showPrimaryButton = model.primary.kind === "connect" || model.primary.kind === "send";

  return (
    <section className="tf-governance-reformat" aria-label="AI run panel">
      <div>
        <p>
          <strong>{descriptor.title}</strong>
        </p>
        <p className="tf-settings-note">{descriptor.disclosure}</p>
        {model.showAllow ? (
          <Switch
            checked={false}
            label={model.allowLabel}
            onChange={(_event, data) => {
              if (data.checked) onAllow();
            }}
          />
        ) : model.consentStatus !== null ? (
          <p className="tf-settings-note">
            {model.consentStatus} ·{" "}
            <Button appearance="transparent" size="small" onClick={onManage}>
              Manage in Settings
            </Button>
          </p>
        ) : null}
      </div>

      {showDisclosure ? (
        <div>
          {model.destinationLine !== null ? <p>{model.destinationLine}</p> : null}
          <p className="tf-settings-note">{model.disclosure}</p>
          <p className="tf-settings-note">{model.exclusions}</p>
          <p className="tf-settings-note">{model.durationLine}</p>
          {model.primary.disabledReason !== undefined ? (
            <p className="tf-settings-note">{model.primary.disabledReason}</p>
          ) : null}
        </div>
      ) : null}

      {model.phase === "running" ? (
        (progress ?? <Button onClick={onCancel}>{model.primary.label}</Button>)
      ) : showPrimaryButton ? (
        <div className="tf-inline-row">
          {model.primary.kind === "connect" ? (
            <Button appearance="primary" onClick={onConnect}>
              {model.primary.label}
            </Button>
          ) : (
            <Button appearance="primary" onClick={onSend} disabled={model.primary.disabled}>
              {model.primary.label}
            </Button>
          )}
        </div>
      ) : null}
    </section>
  );
}
