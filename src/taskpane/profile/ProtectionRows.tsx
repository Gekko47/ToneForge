/** The Protection tab: what may be read and changed. Held with the profile, but not one of its versions. */
import React from "react";
import { Button } from "@fluentui/react-components";
import { selectGovernancePolicy } from "../../core/state/profileSelectors";
import GovernancePolicySection from "../components/GovernancePolicySection";
import { usePersistedState } from "../state/usePersistedState";
import { useSheetStyles } from "../workspace/components/sheetStyles";

export interface ProtectionRowsProps {
  recordId: string;
  /** The picker, drawn when no row is open. */
  header: React.ReactNode;
  onSay: (text: string) => void;
  onAddStyle: () => void;
}

export function ProtectionRows({
  recordId,
  header,
  onSay,
  onAddStyle,
}: ProtectionRowsProps): React.ReactNode {
  const shared = useSheetStyles();
  const policy = selectGovernancePolicy(usePersistedState(), recordId);
  if (policy === null) {
    return (
      <>
        {header}
        <h2 className={shared.title}>Everything is protected</h2>
        <p className={shared.text}>
          A profile needs a style before you can choose what may be changed.
        </p>
        <div>
          <Button onClick={onAddStyle}>Add a style</Button>
        </div>
      </>
    );
  }
  return (
    <GovernancePolicySection
      policy={policy}
      header={header}
      onPolicySaved={() => onSay("Your changes are in use.")}
      onUndone={() => onSay("Changes undone.")}
    />
  );
}
