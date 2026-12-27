/**
 * The one start panel for every lens (findings UX §5.1): a row per engine with
 * its own consent, Quick or Full for Tone, what Send will do, and one Send.
 */
import React from "react";
import { Button, Checkbox, Radio, RadioGroup } from "@fluentui/react-components";
import type { RunPanelModel } from "../runPanelModel";
import { useSheetStyles } from "./sheetStyles";

export interface EngineRow {
  id: "tone" | "substance";
  label: string;
  /** "how it sounds". */
  about: string;
  disclosure: string;
  model: RunPanelModel;
  words: number | null;
  included: boolean;
  onInclude: (on: boolean) => void;
  onAllow: () => void;
}

export interface SamplingChoice {
  scope: "quick" | "full";
  onScope: (scope: "quick" | "full") => void;
  /** "6 sections · 40 passages · 8 requests". */
  estimate: string;
}

export interface StartPanelProps {
  rows: readonly EngineRow[];
  sampling?: SamplingChoice | undefined;
  onSend: () => void;
  onConnect: () => void;
  onManage: () => void;
  /** Offered while a session grant lets re-checks send without a new Send. */
  onStopRechecks?: (() => void) | undefined;
}

export interface SendState {
  connected: boolean;
  ready: readonly EngineRow[];
  sendable: boolean;
  label: string;
  /** The row whose destination and disclosure are shown beside Send. */
  shown: EngineRow | undefined;
}

/** What Send would do with the ticked engines, shared with the run bar. */
export function sendStateOf(rows: readonly EngineRow[]): SendState {
  const connected = rows.some((row) => row.model.phase !== "no-provider");
  const ready = rows.filter((row) => row.included && row.model.phase === "ready");
  const words = Math.max(0, ...ready.map((row) => row.words ?? 0));
  const sendable = ready.length > 0 && ready.every((row) => row.words !== null);
  return {
    connected,
    ready,
    sendable,
    label: sendable
      ? `Send ${words.toLocaleString("en-US")} ${words === 1 ? "word" : "words"} and review`
      : "Send and review",
    // Substance goes to every model Tone does, and to more, so its line covers both.
    shown:
      ready.find((row) => row.id === "substance") ??
      ready[0] ??
      rows.find((row) => row.model.destinationLine !== null),
  };
}

function Row({ row, onManage }: { row: EngineRow; onManage: () => void }): React.ReactNode {
  const styles = useSheetStyles();
  const { model } = row;
  return (
    <div className={styles.tight} role="group" aria-label={`${row.label} review`}>
      <Checkbox
        label={`${row.label}: ${row.about}`}
        checked={row.included && model.phase !== "consent-off"}
        disabled={model.phase !== "ready"}
        onChange={(_event, data) => row.onInclude(data.checked === true)}
      />
      <p className={styles.note}>{row.disclosure}</p>
      {model.showAllow ? (
        <div className={styles.row}>
          <Button aria-label={`Allow ${row.label}`} onClick={row.onAllow}>
            Allow
          </Button>
        </div>
      ) : model.consentStatus !== null ? (
        <div className={styles.row}>
          <p className={styles.note}>{model.consentStatus}</p>
          <Button
            appearance="transparent"
            className={styles.quiet}
            aria-label={`Manage ${row.label} consent in Settings`}
            onClick={onManage}
          >
            Manage
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export default function StartPanel({
  rows,
  sampling,
  onSend,
  onConnect,
  onManage,
  onStopRechecks,
}: StartPanelProps): React.ReactNode {
  const styles = useSheetStyles();
  const send = sendStateOf(rows);
  const { shown } = send;
  return (
    <section className={styles.stack} aria-label="AI run panel">
      <p className={styles.note}>Style, dates and sums are checked on this computer.</p>
      {rows.map((row) => (
        <React.Fragment key={row.id}>
          <Row row={row} onManage={onManage} />
          {row.id === "tone" && sampling !== undefined && row.model.phase === "ready" ? (
            <div className={styles.tight}>
              <RadioGroup
                aria-label="How much to review"
                layout="horizontal"
                value={sampling.scope}
                onChange={(_event, data) =>
                  sampling.onScope(data.value === "quick" ? "quick" : "full")
                }
              >
                <Radio value="quick" label="Quick, a sample" />
                <Radio value="full" label="Full" />
              </RadioGroup>
              <p className={styles.note}>{sampling.estimate}</p>
            </div>
          ) : null}
        </React.Fragment>
      ))}
      {shown !== undefined && send.connected ? (
        <div className={styles.tight}>
          {shown.model.destinationLine !== null ? (
            <p className={styles.text}>{shown.model.destinationLine}</p>
          ) : null}
          <p className={styles.note}>{shown.model.disclosure}</p>
          <p className={styles.note}>{shown.model.exclusions}</p>
          <p className={styles.note}>{shown.model.durationLine}</p>
          {send.ready.length > 0 && !send.sendable ? (
            <p className={styles.note}>Measuring the document…</p>
          ) : null}
        </div>
      ) : null}
      <div className={styles.row}>
        {!send.connected ? (
          <Button appearance="primary" onClick={onConnect}>
            Connect an AI provider
          </Button>
        ) : send.ready.length > 0 ? (
          <Button appearance="primary" onClick={onSend} disabled={!send.sendable}>
            {send.label}
          </Button>
        ) : null}
        {onStopRechecks !== undefined ? (
          <Button appearance="transparent" className={styles.quiet} onClick={onStopRechecks}>
            Stop AI re-checks
          </Button>
        ) : null}
      </div>
    </section>
  );
}
