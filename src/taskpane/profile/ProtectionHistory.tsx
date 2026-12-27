/** History on the Protection tab. It has its own versions, so going back on Style never loosens it. */
import React from "react";
import { goBackToProtection } from "../../core/state/protection";
import { selectGovernanceHistory } from "../../core/state/profileSelectors";
import { useConfirmDialog } from "../components/common/ConfirmDialog";
import { usePersistedState } from "../state/usePersistedState";
import { ProfileHistory } from "./ProfileHistory";
import { protectionHistory, switchedOff } from "./protectionVersions";

export interface ProtectionHistoryProps {
  recordId: string;
  onBack: () => void;
  onSay: (text: string) => void;
}

export function ProtectionHistory({
  recordId,
  onBack,
  onSay,
}: ProtectionHistoryProps): React.ReactNode {
  const versions = selectGovernanceHistory(usePersistedState(), recordId);
  const { confirm, dialog } = useConfirmDialog();

  async function goBack(version: number, when: string): Promise<void> {
    const now = versions.at(-1);
    const then = versions.find((entry) => entry.version === version);
    if (now === undefined || then === undefined) return;
    const off = switchedOff(now, then);
    if (off.length > 0) {
      const agreed = await confirm({
        title: "Switch protection off?",
        message: `This version switches off: ${off.join("; ")}.`,
        confirmLabel: "Go back to this version",
        danger: true,
      });
      if (!agreed) return;
    }
    goBackToProtection(recordId, version);
    onSay(`The protection of ${when} is in use.`);
  }

  return (
    <>
      {dialog}
      <ProfileHistory
        entries={protectionHistory(versions)}
        onBack={onBack}
        onGoBack={(version, when) => void goBack(version, when)}
      />
    </>
  );
}
