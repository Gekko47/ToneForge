/**
 * Rung 3 and 4 of the wording ladder: the author's own replacement, checked
 * locally as they type, with a suggested rewrite only when they ask. A changed
 * fact blocks Apply; a possible one needs a tick. Nothing is applied by itself.
 */
import React, { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Textarea, makeStyles, tokens } from "@fluentui/react-components";
import { DisclosurePanel, StickyActionBar } from "../../components/common";
import ChangeMarks from "./ChangeMarks";
import TrackedOff from "./TrackedOff";
import { useSheetStyles } from "./sheetStyles";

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

/** What the surrounding sheet tells the view. */
export interface ReplacementControls {
  /** Whether the box holds wording that leaving would lose. */
  onDirtyChange?: ((dirty: boolean) => void) | undefined;
  /** Set while the sheet is asking whether to leave. */
  discard?: { onDiscard: () => void; onKeep: () => void } | undefined;
  /** Set while tracked editing is off, so Apply is not offered. */
  trackedOff?: { onTurnOn: () => void; problem?: string | null | undefined } | undefined;
}

export interface ReplacementViewProps extends ReplacementControls {
  original: string;
  /** Why the passage differs, one tap away. */
  why?: string | undefined;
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

export const CHECK_DELAY_MS = 600;

const useStyles = makeStyles({
  box: { width: "100%", fontSize: tokens.fontSizeBase300 },
});

export default function ReplacementView({
  original,
  why,
  possibleWording,
  onCheck,
  onApply,
  onClose,
  suggestion,
  onDirtyChange,
  discard,
  trackedOff,
}: ReplacementViewProps): React.ReactNode {
  const styles = useStyles();
  const shared = useSheetStyles();
  const reasonId = React.useId();
  const [text, setText] = useState(possibleWording ?? original);
  const [check, setCheck] = useState<ReplacementCheckView | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  /* The author's text from before a suggestion replaced it. */
  const [before, setBefore] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  /* The wording as it is when an answer arrives, not when it was asked for. */
  const latestText = useRef(text);
  latestText.current = text;
  const [note, setNote] = useState<string | null>(null);
  const checkRef = useRef(onCheck);
  checkRef.current = onCheck;
  const unchanged = text === original || text.trim().length === 0;
  const dirty = text !== (possibleWording ?? original);
  const words = original.split(/\s+/).filter(Boolean).length;

  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (unchanged) return;
    const timer = setTimeout(() => setCheck(checkRef.current(text)), CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, unchanged]);

  function show(next: string): void {
    setText(next);
    setCheck(null);
    setAcknowledged(false);
    setRefusal(null);
  }

  async function ask(control: SuggestionControl): Promise<void> {
    setAsking(false);
    setBusy(true);
    setNote(null);
    try {
      const answer = await control.request();
      setNote(answer.message);
      if (answer.text !== null) {
        setBefore(latestText.current);
        show(answer.text);
        setCheck(checkRef.current(answer.text));
      }
    } catch (error: unknown) {
      setNote(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function apply(): Promise<void> {
    // Checked again at press time, so an unchecked edit cannot slip through.
    const latest = checkRef.current(text);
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

  const blocked = check?.blocked ?? null;
  const needsTick = check !== null && blocked === null && check.warnings.length > 0;
  const applyReason = unchanged
    ? "Change the wording first."
    : (blocked ?? (needsTick && !acknowledged ? "Tick the box to apply it." : null));

  function footer(): React.ReactNode {
    const asked = cancelling ? { onDiscard: onClose, onKeep: () => setCancelling(false) } : discard;
    if (asked !== undefined) {
      return (
        <>
          <p className={shared.text}>Discard your wording?</p>
          <div className={shared.row}>
            <Button appearance="primary" onClick={asked.onDiscard}>
              Discard
            </Button>
            <Button onClick={asked.onKeep}>Keep editing</Button>
          </div>
        </>
      );
    }
    if (asking && suggestion !== undefined) {
      return (
        <>
          <p className={shared.text}>
            {`Send this paragraph (about ${words} words) to ${suggestion.provider}?`}
          </p>
          <div className={shared.row}>
            {suggestion.allowed ? (
              <Button appearance="primary" onClick={() => void ask(suggestion)}>
                Send and ask
              </Button>
            ) : (
              <Button appearance="primary" onClick={suggestion.onAllow}>
                Allow
              </Button>
            )}
            <Button appearance="subtle" onClick={() => setAsking(false)}>
              Back
            </Button>
          </div>
        </>
      );
    }
    return (
      <>
        {refusal !== null ? (
          <p role="alert" className={shared.note}>
            {refusal}
          </p>
        ) : null}
        {trackedOff !== undefined ? (
          <TrackedOff {...trackedOff} />
        ) : (
          <div className={shared.row}>
            <Button
              appearance="primary"
              disabled={busy || applyReason !== null}
              {...(applyReason === null ? {} : { "aria-describedby": reasonId })}
              onClick={() => void apply()}
            >
              Apply my replacement
            </Button>
          </div>
        )}
        {trackedOff === undefined && applyReason !== null && blocked === null ? (
          <p id={reasonId} className={shared.note}>
            {applyReason}
          </p>
        ) : null}
        <div className={shared.row}>
          {suggestion !== undefined ? (
            <Button
              appearance="subtle"
              className={shared.quiet}
              disabled={busy}
              onClick={() => setAsking(true)}
            >
              Ask for a suggested rewrite
            </Button>
          ) : null}
          <Button
            appearance="subtle"
            className={shared.quiet}
            onClick={() => (dirty ? setCancelling(true) : onClose())}
          >
            Cancel
          </Button>
        </div>
      </>
    );
  }

  return (
    <div className={shared.stack} role="group" aria-label="Your replacement">
      {why !== undefined ? (
        <DisclosurePanel title="Why it differs">
          <p className={shared.text}>{why}</p>
        </DisclosurePanel>
      ) : null}
      {possibleWording !== undefined ? (
        <p className={shared.note}>Possible wording to match the rest of the document.</p>
      ) : null}
      <Textarea
        aria-label="Replacement wording"
        className={styles.box}
        resize="vertical"
        rows={5}
        value={text}
        onChange={(_event, data) => show(data.value)}
      />
      {before !== null ? (
        <div className={shared.tight}>
          <ChangeMarks original={original} revised={text} />
          <div className={shared.row}>
            <Button
              appearance="subtle"
              onClick={() => {
                show(before);
                setBefore(null);
              }}
            >
              Restore my text
            </Button>
          </div>
        </div>
      ) : null}
      {note !== null ? <p className={shared.note}>{note}</p> : null}
      {check !== null && !unchanged ? (
        <div className={shared.tight}>
          {check.movement !== undefined ? (
            <p className={shared.text}>{MOVEMENT_TEXT[check.movement]}</p>
          ) : null}
          {blocked !== null ? (
            <p id={reasonId} className={shared.text}>
              {blocked}
            </p>
          ) : null}
          {check.warnings.map((warning) => (
            <p key={warning} className={shared.text}>
              {warning}
            </p>
          ))}
          {blocked === null && check.warnings.length === 0 ? (
            <p className={shared.text}>No figures or dates change.</p>
          ) : null}
        </div>
      ) : null}
      {needsTick ? (
        <Checkbox
          label="I have checked these changes and they are intended"
          checked={acknowledged}
          onChange={(_event, data) => setAcknowledged(data.checked === true)}
        />
      ) : null}
      <StickyActionBar className={shared.bleed}>
        <div className={shared.footer}>{footer()}</div>
      </StickyActionBar>
    </div>
  );
}
