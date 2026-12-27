/**
 * AI work above the list (findings UX §5.1): one line before any consent, two
 * once a lens is allowed, a fixed block while running, and the result line
 * afterwards. The full start panel opens in place.
 */
import React, { useState } from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { IconButton } from "../../components/common/IconButton";
import { toneForgeIcons } from "../../theme/icons";
import StartPanel, { sendStateOf, type StartPanelProps } from "./StartPanel";
import { useSheetStyles } from "./sheetStyles";

const useStyles = makeStyles({
  running: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXXS,
    minHeight: "72px",
  },
  done: { display: "flex", alignItems: "center", gap: tokens.spacingHorizontalXS },
});

export interface RunLine {
  label: string;
  /** Stage and count, e.g. "Comparing passages, 4 of 12". */
  stage: string;
}

export interface RunFailure {
  id: "tone" | "substance";
  label: string;
  reason: string;
}

export interface RunBarProps {
  panel: StartPanelProps;
  /** Whether the full panel is shown without being asked for. */
  panelOpen: boolean;
  running: readonly RunLine[];
  onCancel: () => void;
  /** "Reviewed 12,400 words · 16:04", after a run. */
  reviewed?: string | undefined;
  failures: readonly RunFailure[];
  onRetry: (id: "tone" | "substance") => void;
  /** Cancellations, stale runs and other notes about the last run. */
  notes: readonly string[];
  errors: readonly string[];
}

export default function RunBar({
  panel,
  panelOpen,
  running,
  onCancel,
  reviewed,
  failures,
  onRetry,
  notes,
  errors,
}: RunBarProps): React.ReactNode {
  const styles = useStyles();
  const shared = useSheetStyles();
  const [asked, setAsked] = useState(false);
  const send = sendStateOf(panel.rows);
  const allowed = panel.rows.some(
    (row) => !row.model.showAllow && row.model.phase !== "no-provider",
  );
  const open = panelOpen || asked;
  const Again = toneForgeIcons.refreshSmall;

  function body(): React.ReactNode {
    if (running.length > 0) {
      return (
        <div className={styles.running}>
          {running.map((line) => (
            <p key={line.label} className={shared.note}>{`${line.label}: ${line.stage}`}</p>
          ))}
          <div className={shared.row}>
            <Button onClick={onCancel}>Cancel review</Button>
          </div>
        </div>
      );
    }
    if (open) {
      return (
        <>
          <StartPanel {...panel} />
          {asked && !panelOpen ? (
            <div className={shared.row}>
              <Button appearance="subtle" onClick={() => setAsked(false)}>
                Close options
              </Button>
            </div>
          ) : null}
        </>
      );
    }
    if (reviewed !== undefined) {
      return (
        <div className={styles.done}>
          <p className={shared.note}>{reviewed}</p>
          <IconButton
            name="Review again"
            icon={<Again aria-hidden="true" />}
            onClick={() => setAsked(true)}
          />
        </div>
      );
    }
    if (!allowed) {
      return (
        <div className={shared.row}>
          <Button appearance="subtle" className={shared.quiet} onClick={() => setAsked(true)}>
            Add Tone and Substance ›
          </Button>
        </div>
      );
    }
    return (
      <div className={shared.tight}>
        {send.shown === undefined ? null : (
          <>
            <p className={shared.note}>{send.shown.model.destinationLine}</p>
            <p className={shared.note}>
              {`${send.shown.model.disclosure} ${send.shown.model.exclusions}`}
            </p>
          </>
        )}
        <div className={shared.row}>
          <Button appearance="primary" disabled={!send.sendable} onClick={panel.onSend}>
            {send.label}
          </Button>
          <Button appearance="subtle" className={shared.quiet} onClick={() => setAsked(true)}>
            Options
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={shared.tight}>
      {body()}
      {failures.map((failure) => (
        <div key={failure.id} className={shared.row}>
          <p role="alert" className={shared.note}>
            {`${failure.label} did not finish: ${failure.reason}`}
          </p>
          <Button onClick={() => onRetry(failure.id)}>{`Try ${failure.label} again`}</Button>
        </div>
      ))}
      {errors.map((error) => (
        <p key={error} role="alert" className={shared.note}>
          {error}
        </p>
      ))}
      {notes.map((note) => (
        <p key={note} className={shared.note}>
          {note}
        </p>
      ))}
    </div>
  );
}
