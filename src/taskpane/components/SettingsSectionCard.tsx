import React from "react";
import { Button, MessageBar } from "@fluentui/react-components";
import { INITIAL_SECTION_STATUS, type SectionStatus } from "../settings/settingsModel";
import { useShellAnnouncementOnChange } from "../shell/announcementContext";

export interface SettingsSectionCardProps {
  title: string;
  description: string;
  status: SectionStatus;
  saveLabel: string;
  onSave: () => void;
  onCancel: () => void;
  children: React.ReactNode;
}

/**
 * Shared chrome for one independently-saved settings section.
 *
 * The saved message is ordinary visible text; it announces through the pane's
 * single shell live region (ADR-0062), and only after a successful save, so
 * unsaved edits are not announced as if they were applied.
 */
export default function SettingsSectionCard({
  title,
  description,
  status,
  saveLabel,
  onSave,
  onCancel,
  children,
}: SettingsSectionCardProps): React.ReactNode {
  const headingId = `${title.replace(/\s+/g, "-").toLowerCase()}-heading`;
  const savedMessage = status.savedAt ? `${title} settings saved.` : null;
  useShellAnnouncementOnChange(savedMessage);
  return (
    <section className="tf-settings-section" aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      <p className="tf-sub">{description}</p>
      {status.error && (
        <MessageBar intent="error" role="alert">
          {status.error}
        </MessageBar>
      )}
      {savedMessage !== null && <MessageBar intent="success">{savedMessage}</MessageBar>}
      <div className="tf-settings-fields">{children}</div>
      <div className="tf-settings-actions">
        <Button appearance="primary" onClick={onSave} disabled={!status.dirty}>
          {saveLabel}
        </Button>
        <Button onClick={onCancel} disabled={!status.dirty}>
          Cancel
        </Button>
      </div>
    </section>
  );
}

export { INITIAL_SECTION_STATUS };
