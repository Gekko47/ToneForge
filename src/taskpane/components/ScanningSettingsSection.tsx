/**
 * When the pane checks the document. Off by choice is a stored setting, never the default
 * written back over it.
 */

import React from "react";
import { Switch } from "@fluentui/react-components";
import { loadState, saveState } from "../../core/state/persistence";

/** The obvious fear is that this turns ToneForge off, so the way back is always visible. */
export const AUTO_SCAN_OFF_NOTE =
  "ToneForge will not check as you type. Review again on Full review still works.";

export default function ScanningSettingsSection(): React.ReactNode {
  const [on, setOn] = React.useState(() => loadState().settings.autoScan);
  const noteId = React.useId();

  function change(next: boolean): void {
    const current = loadState();
    saveState({ ...current, settings: { ...current.settings, autoScan: next } });
    setOn(next);
  }

  return (
    <section className="tf-settings-section" aria-labelledby="scanning-heading">
      <h2 id="scanning-heading">Checking</h2>
      <Switch
        label="Check as I type"
        aria-describedby={on ? undefined : noteId}
        checked={on}
        onChange={(_event, data) => change(data.checked)}
      />
      {on ? null : (
        <p id={noteId} className="tf-sub">
          {AUTO_SCAN_OFF_NOTE}
        </p>
      )}
    </section>
  );
}
