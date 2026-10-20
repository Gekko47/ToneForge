import React from "react";
import ProfileEditor from "../components/ProfileEditor";
import { Breadcrumb } from "../shell";
import { parentRoute } from "../routes";
import ProfileRecordSection from "../components/ProfileRecordSection";
import { readActiveGovernanceContext } from "../activeGovernance";
import { saveProfileRecord } from "../../core/state/persistence";
import type { ProfileRecord } from "../../core/domain/ProfileRecord";
import type { WordCapabilities } from "../../word/capabilityProbe";

export interface DeterministicStyleProps {
  onBack: () => void;
  /**
   * The probed Word capabilities, forwarded to the profile editor.
   *
   * The dashboard has already probed by the time this page can be reached; the
   * value is passed rather than re-probed so the sections are marked from the
   * same evidence the review used.
   */
  capabilities?: WordCapabilities | null;
}

export default function DeterministicStyle({
  onBack,
  capabilities = null,
}: DeterministicStyleProps): React.ReactNode {
  const [record, setRecord] = React.useState<ProfileRecord | null>(
    readActiveGovernanceContext().record,
  );

  // Re-read rather than patch local state. `saveProfileRecord` rewrites the
  // governance profile's wrapped style, so a record held in a React copy would
  // go stale the moment anything else touched the store.
  function refreshFromStore(): void {
    setRecord(readActiveGovernanceContext().record);
  }

  React.useEffect(() => {
    refreshFromStore();
  }, []);

  // Both writers below re-read rather than patching local state. `saveProfileRecord`
  // rewrites the governance profile's wrapped style, so a policy held in a React
  // copy would silently go stale after any record edit.
  function applyRecord(next: ProfileRecord): void {
    saveProfileRecord(next);
    refreshFromStore();
  }

  // The editor persists the record itself, so the page re-reads it rather than
  // keeping a copy that could overwrite the freshly saved draft later.
  function refreshRecord(_saved: ProfileRecord): void {
    refreshFromStore();
  }

  return (
    <div data-page="profile">
      <Breadcrumb parent={parentRoute("profile")} onBack={onBack} />
      {record !== null && <ProfileRecordSection record={record} onChange={applyRecord} />}
      <ProfileEditor onRecordSaved={refreshRecord} capabilities={capabilities} />
    </div>
  );
}
