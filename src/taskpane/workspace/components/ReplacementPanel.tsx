/**
 * Rung 3: the author's own replacement, checked locally before it is applied.
 *
 * The box starts with the passage as it stands. A changed fact blocks Apply;
 * a possible one needs a tick. No model is involved here.
 */
import React, { useState } from "react";
import { Button, Checkbox, Textarea, makeStyles, tokens } from "@fluentui/react-components";

export interface ReplacementCheckView {
  movement: "closer" | "about_the_same" | "further" | "not_measurable";
  blocked: string | null;
  warnings: readonly string[];
}

export interface ReplacementPanelProps {
  original: string;
  onCheck: (replacement: string) => ReplacementCheckView;
  onApply: (replacement: string) => Promise<{ applied: boolean; refusal: string | null }>;
  onClose: () => void;
}

export const MOVEMENT_TEXT: Readonly<Record<ReplacementCheckView["movement"], string>> = {
  closer: "Closer to what is expected.",
  about_the_same: "About the same as before.",
  further: "Further from what is expected.",
  not_measurable: "This cannot be measured here. Re-check after applying to ask the AI.",
};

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

export default function ReplacementPanel({
  original,
  onCheck,
  onApply,
  onClose,
}: ReplacementPanelProps): React.ReactNode {
  const styles = useStyles();
  const [text, setText] = useState(original);
  const [check, setCheck] = useState<ReplacementCheckView | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const unchanged = text === original || text.trim().length === 0;

  async function apply(): Promise<void> {
    // Checked again at press time, so an unchecked edit cannot slip through.
    const latest = onCheck(text);
    setCheck(latest);
    if (latest.blocked !== null) return;
    if (latest.warnings.length > 0 && !acknowledged) return;
    setBusy(true);
    try {
      const outcome = await onApply(text);
      setRefusal(outcome.applied ? null : outcome.refusal);
      if (outcome.applied) onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.root} role="group" aria-label="Your replacement">
      <Textarea
        aria-label="Replacement wording"
        resize="vertical"
        value={text}
        onChange={(_event, data) => {
          setText(data.value);
          setCheck(null);
          setAcknowledged(false);
          setRefusal(null);
        }}
      />
      {check !== null ? (
        <div role="status">
          <p className={styles.text}>{MOVEMENT_TEXT[check.movement]}</p>
          {check.blocked !== null ? <p className={styles.text}>{check.blocked}</p> : null}
          {check.warnings.map((warning) => (
            <p key={warning} className={styles.text}>
              {warning}
            </p>
          ))}
        </div>
      ) : null}
      {check !== null && check.blocked === null && check.warnings.length > 0 ? (
        <Checkbox
          label="I have checked these changes and they are intended"
          checked={acknowledged}
          onChange={(_event, data) => setAcknowledged(data.checked === true)}
        />
      ) : null}
      {refusal !== null ? (
        <p role="alert" className={styles.text}>
          {refusal}
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button disabled={unchanged} onClick={() => setCheck(onCheck(text))}>
          Check my wording
        </Button>
        <Button
          appearance="primary"
          disabled={unchanged || busy || (check !== null && check.blocked !== null)}
          onClick={() => void apply()}
        >
          Apply my replacement
        </Button>
        <Button appearance="subtle" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
}
