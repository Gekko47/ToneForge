import React from "react";
import { Button, Link, Switch } from "@fluentui/react-components";
import type { PersistedState } from "../../core/state/persistence";
import type { AiFeature } from "../../core/state/aiConsentRecord";
import { DecisionFallbackPolicyControl } from "./DecisionFallbackPolicyControl";
import { SECTION_COPY } from "../copy/sectionCopy";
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

  function setFeatureConsent(feature: AiFeature, enabled: boolean): void {
    const next = enabled
      ? grantFeatureConsent(feature, "settings")
      : revokeFeatureConsent(feature, "settings");
    onChange(next);
  }

  return (
    <section className="tf-settings-section" aria-label="AI features">
      <h2 className="tf-role-title">AI features</h2>
      <p className="tf-sub">{SECTION_COPY["settings.sending"].thesis}</p>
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
              <h3 className="tf-subheading">{descriptor.title}</h3>
              <Switch
                label={descriptor.switchLabel}
                checked={enabled}
                onChange={(_event, data) => setFeatureConsent(descriptor.feature, data.checked)}
              />
              <p className="tf-settings-note">{descriptor.disclosure}</p>
              {status !== null ? (
                <div className="tf-settings-actions">
                  <p className="tf-settings-note">{status}</p>
                  {enabled ? (
                    <Button
                      appearance="transparent"
                      onClick={() => setFeatureConsent(descriptor.feature, false)}
                    >
                      Revoke
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <Link href={AI_DATA_FLOW_HREF}>What AI features send and keep</Link>
      <DecisionFallbackPolicyControl
        value={settings.decisionFallbackPolicy}
        onChange={(next) => {
          onChange({
            ...state,
            settings: { ...settings, decisionFallbackPolicy: next },
          });
        }}
      />
    </section>
  );
}
