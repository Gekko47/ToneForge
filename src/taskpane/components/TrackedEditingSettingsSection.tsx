import React, { useState } from "react";
import { Switch } from "@fluentui/react-components";
import { Button } from "@fluentui/react-components";
import { useShellAnnouncementOnChange } from "../shell/announcementContext";
import { enableTrackedEditing } from "../settings/enableTrackedEditing";
import {
  isTrackedEditingEnabled,
  prepareReformatHost,
  setTrackedEditingEnabled,
} from "../../reformat";
import type { WordCapabilities } from "../../word/capabilityProbe";
import { Notice } from "./common/Notice";

/**
 * Tracked editing control.
 *
 * This is an ordinary user setting, not a diagnostic, so it lives in Settings
 * rather than in the troubleshooting surface. Apply always re-probes the host
 * and re-checks every operation in the plan, so this toggle is the user's
 * standing intent, never a substitute for that gate.
 *
 * The enable path persists `true` **before** calling the non-destructive
 * `prepareReformatHost()` probe, so the stored preference is already on when
 * the probe runs and the toggle does not snap back off. This component never
 * arms the mutation adapter: `prepareTrackedEditing()` remains the only arming
 * path, called immediately before Apply.
 */
export default function TrackedEditingSettingsSection(): React.ReactNode {
  const [enabled, setEnabled] = useState(isTrackedEditingEnabled);
  const [capabilities, setCapabilities] = useState<WordCapabilities | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useShellAnnouncementOnChange(message);

  async function change(_event: unknown, checked: boolean): Promise<void> {
    setMessage(null);

    if (!checked) {
      setTrackedEditingEnabled(false);
      setEnabled(false);
      setMessage("ToneForge will not change this document. Findings still appear.");
      return;
    }

    setBusy(true);
    try {
      const result = await enableTrackedEditing();
      if (result.capabilities !== null) setCapabilities(result.capabilities);
      setEnabled(result.enabled);
      setMessage(result.message);
    } finally {
      setBusy(false);
    }
  }

  async function probe(): Promise<void> {
    setBusy(true);
    try {
      setCapabilities(await prepareReformatHost());
    } catch {
      setCapabilities(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="tf-settings-section" aria-labelledby="tracked-editing-heading">
      <h2 id="tracked-editing-heading">Tracked changes</h2>
      <div className="tf-settings-fields">
        <Switch
          label="Let ToneForge change the document"
          checked={enabled}
          disabled={busy}
          onChange={(event, data) => void change(event, data.checked)}
        />
        {message && <Notice intent={enabled ? "info" : "warning"}>{message}</Notice>}
        {/*
          Assertive inline error, kept as `role="alert"` deliberately: the host
          capability refusal blocks the control the user just tried to turn on.
        */}
        {capabilities !== null && capabilities.supportsRevisions === false && (
          <Notice intent="error" role="alert">
            This version of Word cannot track ToneForge’s changes, so nothing will be changed.
          </Notice>
        )}
      </div>
      <div className="tf-settings-actions">
        <Button onClick={() => void probe()} disabled={busy}>
          {busy ? "Checking Word…" : "Check this version of Word"}
        </Button>
      </div>
    </section>
  );
}
