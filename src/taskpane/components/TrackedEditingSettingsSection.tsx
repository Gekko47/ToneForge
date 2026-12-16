import React, { useState } from "react";
import { MessageBar, Switch } from "@fluentui/react-components";
import { Button } from "@fluentui/react-components";
import { useShellAnnouncementOnChange } from "../shell/announcementContext";
import {
  isTrackedEditingEnabled,
  prepareReformatHost,
  setTrackedEditingEnabled,
} from "../../reformat";
import type { WordCapabilities } from "../../word/capabilityProbe";
import { SECTION_COPY } from "../copy/sectionCopy";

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
      setMessage(
        "Tracked editing is disabled. Preview and review stay available; Apply is blocked.",
      );
      return;
    }

    setBusy(true);
    // Persist the intent first so the toggle reflects the user's choice while
    // the non-destructive host probe runs. The probe does not read this flag; if
    // it refuses the host capability, the refusal path below reverts the
    // preference and explains why.
    setTrackedEditingEnabled(true);
    try {
      const capabilities = await prepareReformatHost();
      setCapabilities(capabilities);
      if (!capabilities.supportsRevisions) {
        setTrackedEditingEnabled(false);
        setEnabled(false);
        setMessage(
          "This Word host does not expose the revision capability required for tracked editing.",
        );
        return;
      }
      setEnabled(true);
      setMessage(
        "Tracked editing is enabled. Apply still re-checks every change against this host.",
      );
    } catch (error: unknown) {
      setTrackedEditingEnabled(false);
      setEnabled(false);
      setMessage(
        error instanceof Error
          ? `Tracked editing could not be prepared: ${error.message}`
          : "Tracked editing could not be prepared. Check the host diagnostics and retry.",
      );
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
      <h2 id="tracked-editing-heading">Tracked editing</h2>
      <p className="tf-sub">{SECTION_COPY["settings.trackedEditing"].thesis}</p>
      <div className="tf-settings-fields">
        <Switch
          label="Allow ToneForge to apply tracked changes"
          checked={enabled}
          disabled={busy}
          onChange={(event, data) => void change(event, data.checked)}
        />
        {message && <MessageBar intent={enabled ? "info" : "warning"}>{message}</MessageBar>}
        {/*
          Assertive inline error, kept as `role="alert"` deliberately: the host
          capability refusal blocks the control the user just tried to turn on.
        */}
        {capabilities !== null && capabilities.supportsRevisions === false && (
          <MessageBar intent="error" role="alert">
            This host lacks revision support, so tracked editing cannot arm; preview and review
            remain.
          </MessageBar>
        )}
      </div>
      <div className="tf-settings-actions">
        <Button onClick={() => void probe()} disabled={busy}>
          {busy ? "Checking this Word host…" : "Check this Word host"}
        </Button>
      </div>
    </section>
  );
}
