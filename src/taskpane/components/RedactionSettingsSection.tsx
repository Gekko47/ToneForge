import React from "react";
import { Link, Switch } from "@fluentui/react-components";
import type { PersistedState } from "../../core/state/persistence";
import type { AiFeature } from "../../core/state/aiConsentRecord";
import { grantFeatureConsent, revokeFeatureConsent } from "../settings/aiConsentActions";
import {
  AI_DATA_FLOW_HREF,
  AI_FEATURES,
  formatConsentRecordLine,
} from "../settings/aiFeatureDisclosure";

export interface RedactionSettingsSectionProps {
  state: PersistedState;
  onChange: (next: PersistedState) => void;
}

/**
 * AI feature permissions and their metadata record.
 *
 * Each feature has its own independent persisted flag; none is derived from
 * another. Grants and revokes go through the one consent writer, and the record
 * line makes an inline grant visible here. The record is never a gate.
 */
export function RedactionSettingsSection({
  state,
  onChange,
}: RedactionSettingsSectionProps): React.ReactNode {
  const settings = state.settings;
  const id = React.useId();

  function setFeatureConsent(feature: AiFeature, enabled: boolean): void {
    const next = enabled
      ? grantFeatureConsent(feature, "settings")
      : revokeFeatureConsent(feature, "settings");
    onChange(next);
  }

  return (
    <section className="tf-settings-section" aria-label="What may be sent">
      <h2 className="tf-role-title">What may be sent</h2>
      <div className="tf-settings-fields">
        {AI_FEATURES.map((descriptor) => {
          const enabled = settings[descriptor.flagKey] === true;
          const entry = settings.aiConsentRecord?.[descriptor.feature];
          const status =
            entry !== undefined
              ? formatConsentRecordLine(descriptor.feature, entry)
              : enabled
                ? "Allowed (date not recorded)"
                : null;
          return (
            <div key={descriptor.feature}>
              <Switch
                label={descriptor.switchLabel}
                aria-describedby={`${id}-${descriptor.feature}`}
                checked={enabled}
                onChange={(_event, data) => setFeatureConsent(descriptor.feature, data.checked)}
              />
              <p id={`${id}-${descriptor.feature}`} className="tf-settings-note">
                {descriptor.disclosure}
              </p>
              {status !== null ? <p className="tf-settings-note">{status}</p> : null}
            </div>
          );
        })}
      </div>
      <Link href={AI_DATA_FLOW_HREF}>What is sent and kept</Link>
    </section>
  );
}
