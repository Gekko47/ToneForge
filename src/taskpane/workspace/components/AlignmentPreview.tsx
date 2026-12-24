/** The change "Make this match" would make. It is always shown before Apply. */
import React, { useState } from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";

export interface AlignmentPreviewProps {
  preview: string;
  note: string;
  onApply: () => Promise<{ applied: boolean; refusal: string | null }>;
  onClose: () => void;
}

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXS,
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
  },
  text: { margin: 0, overflowWrap: "anywhere" },
  actions: { display: "flex", flexWrap: "wrap", gap: tokens.spacingHorizontalS },
});

export default function AlignmentPreview({
  preview,
  note,
  onApply,
  onClose,
}: AlignmentPreviewProps): React.ReactNode {
  const styles = useStyles();
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  async function apply(): Promise<void> {
    setBusy(true);
    try {
      const outcome = await onApply();
      setRefusal(outcome.applied ? null : outcome.refusal);
      if (outcome.applied) onClose();
    } catch (error: unknown) {
      setRefusal(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.root} role="group" aria-label="Make this match">
      <p className={styles.text}>{preview}</p>
      <p className={styles.text}>{note}</p>
      {refusal !== null ? (
        <p role="alert" className={styles.text}>
          {refusal}
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button appearance="primary" disabled={busy} onClick={() => void apply()}>
          Apply this change
        </Button>
        <Button appearance="subtle" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
}
