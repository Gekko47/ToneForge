/** Offered in place of a decision that would write while tracked editing is off. */
import React from "react";
import { Button } from "@fluentui/react-components";
import { useSheetStyles } from "./sheetStyles";

export const TRACKED_OFF_SENTENCE =
  "Changes are made as tracked changes, and changes are switched off.";

export interface TrackedOffProps {
  onTurnOn: () => void;
  /** Why turning it on did not work, when it did not. */
  problem?: string | null | undefined;
}

export default function TrackedOff({ onTurnOn, problem }: TrackedOffProps): React.ReactNode {
  const styles = useSheetStyles();
  return (
    <div className={styles.tight}>
      <p className={styles.note}>{problem ?? TRACKED_OFF_SENTENCE}</p>
      <div className={styles.row}>
        <Button appearance="primary" onClick={onTurnOn}>
          Turn on tracked editing
        </Button>
      </div>
    </div>
  );
}
