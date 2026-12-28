import React from "react";
import { Link, Switch } from "@fluentui/react-components";
import type { PersistedState } from "../../core/state/persistence";
import { revokeFeatureConsent } from "../settings/aiConsentActions";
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
 * another. Permission is asked for where text is about to be sent (UX-D5); this list
 * shows what was allowed and takes it back. The record is never a gate.
 */
export function RedactionSettingsSection({
  state,
  onChange,
}: RedactionSettingsSectionProps): React.ReactNode {
  const settings = state.settings;
  const id = React.useId();

  return (
    <section className="tf-settings-section" aria-label="What may be sent">
      <h2>What may be sent</h2>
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
                disabled={!enabled}
                onChange={() => onChange(revokeFeatureConsent(descriptor.feature, "settings"))}
              />
              <p id={`${id}-${descriptor.feature}`} className="tf-settings-note">
                {descriptor.disclosure}
                {enabled ? null : " You are asked when you first use it."}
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
