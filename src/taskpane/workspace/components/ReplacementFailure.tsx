/** The passage could not be found again, so nothing can be written over it. */
import React from "react";
import { Button } from "@fluentui/react-components";
import { StickyActionBar } from "../../components/common";
import { useSheetStyles } from "./sheetStyles";

export default function ReplacementFailure({
  reason,
  onBack,
}: {
  reason: string;
  onBack: () => void;
}): React.ReactNode {
  const styles = useSheetStyles();
  return (
    <StickyActionBar className={styles.bleed}>
      <div className={styles.footer}>
        <p role="alert" className={styles.note}>
          {reason}
        </p>
        <Button onClick={onBack}>Back</Button>
      </div>
    </StickyActionBar>
  );
}
