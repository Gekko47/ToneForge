/**
 * Rung 3: the author's own replacement, checked locally before it is applied.
 *
 * The box starts with the passage as it stands. A changed fact blocks Apply;
 * a possible one needs a tick. No model is involved here.
 */
import React, { useState } from "react";
import { Button, Checkbox, Switch, Textarea, makeStyles, tokens } from "@fluentui/react-components";
import SemanticRewriteComparison from "../../components/semantic/SemanticRewriteComparison";

export interface ReplacementCheckView {
  /** Absent when there is no tone to move towards. */
  movement?: "closer" | "about_the_same" | "further" | "not_measurable" | undefined;
  blocked: string | null;
  warnings: readonly string[];
}

export interface SuggestionControl {
  /** Where the paragraph would be sent. */
  provider: string;
  /** False until the author has allowed model rewriting. */
  allowed: boolean;
  onAllow: () => void;
  request: () => Promise<{ text: string | null; message: string | null }>;
}

export interface ReplacementPanelProps {
  original: string;
  /** Wording to start from, offered for editing and never applied as is. */
  possibleWording?: string | undefined;
  onCheck: (replacement: string) => ReplacementCheckView;
  onApply: (
    replacement: string,
    suggested: boolean,
  ) => Promise<{ applied: boolean; refusal: string | null }>;
  /** Present when a suggestion can be asked for. */
  suggestion?: SuggestionControl | undefined;
  onClose: () => void;
}

export const MOVEMENT_TEXT: Readonly<
  Record<NonNullable<ReplacementCheckView["movement"]>, string>
> = {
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
  suggestion,
  possibleWording,
}: ReplacementPanelProps): React.ReactNode {
  const styles = useStyles();
  const [text, setText] = useState(possibleWording ?? original);
  const [check, setCheck] = useState<ReplacementCheckView | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const unchanged = text === original || text.trim().length === 0;
  /* The author's text from before a suggestion replaced it. */
  const [before, setBefore] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const words = original.split(/\s+/).filter(Boolean).length;

  function show(next: string): void {
    setText(next);
    setCheck(null);
    setAcknowledged(false);
    setRefusal(null);
  }

  async function ask(control: SuggestionControl): Promise<void> {
    setBusy(true);
    setNote(null);
    try {
      const answer = await control.request();
      setNote(answer.message);
      if (answer.text !== null) {
        setBefore(text);
        show(answer.text);
        setCheck(onCheck(answer.text));
      }
    } catch (error: unknown) {
      setNote(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function apply(): Promise<void> {
    // Checked again at press time, so an unchecked edit cannot slip through.
    const latest = onCheck(text);
    setCheck(latest);
    if (latest.blocked !== null) return;
    if (latest.warnings.length > 0 && !acknowledged) return;
    setBusy(true);
    try {
      const outcome = await onApply(text, before !== null);
      setRefusal(outcome.applied ? null : outcome.refusal);
      if (outcome.applied) onClose();
    } catch (error: unknown) {
      setRefusal(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.root} role="group" aria-label="Your replacement">
      {possibleWording !== undefined ? (
        <p className={styles.text}>Possible wording to match the rest of the document.</p>
      ) : null}
      <Textarea
        aria-label="Replacement wording"
        resize="vertical"
        value={text}
        onChange={(_event, data) => show(data.value)}
      />
      {before !== null ? (
        <SemanticRewriteComparison original={original} revised={text} unchanged={unchanged} />
      ) : null}
      {check !== null ? (
        <div role="status">
          {check.movement !== undefined ? (
            <p className={styles.text}>{MOVEMENT_TEXT[check.movement]}</p>
          ) : null}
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
      {suggestion !== undefined ? (
        <div>
          <p className={styles.text}>
            {`Send this paragraph (≈${words} words) to ${suggestion.provider} and ask for a suggestion.`}
          </p>
          {suggestion.allowed ? (
            <Button disabled={busy} onClick={() => void ask(suggestion)}>
              Ask for a suggested rewrite
            </Button>
          ) : (
            <Switch checked={false} label="Allow" onChange={() => suggestion.onAllow()} />
          )}
          {before !== null ? (
            <Button
              appearance="subtle"
              onClick={() => {
                show(before);
                setBefore(null);
              }}
            >
              Restore my text
            </Button>
          ) : null}
          {note !== null ? (
            <p role="status" className={styles.text}>
              {note}
            </p>
          ) : null}
        </div>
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
