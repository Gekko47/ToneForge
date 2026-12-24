/**
 * The one run panel for all three engines (Batch 57): a row each, its own
 * Allow, and one Send over the engines that are ticked and ready.
 */
import React from "react";
import { Button, Checkbox, Switch, makeStyles, tokens } from "@fluentui/react-components";
import { aiFeatureDescriptor } from "../../settings/aiFeatureDisclosure";
import type { RunPanelModel } from "../runPanelModel";

export interface EngineRow {
  id: "tone" | "substance";
  label: string;
  model: RunPanelModel;
  words: number | null;
  included: boolean;
  /** Why the last run of this engine did not finish. */
  problem?: string | undefined;
  /** The document or profile moved while this engine was running. */
  stale?: boolean | undefined;
  onInclude: (on: boolean) => void;
  onAllow: () => void;
  onRetry: () => void;
}

export interface EngineRunPanelProps {
  rows: readonly EngineRow[];
  running: boolean;
  onSend: () => void;
  onCancel: () => void;
  onConnect: () => void;
  onManage: () => void;
  /** Offered while a session grant lets re-checks send without a new Send. */
  onStopRechecks?: (() => void) | undefined;
  progress?: React.ReactNode | undefined;
}

const useStyles = makeStyles({
  root: { display: "flex", flexDirection: "column", gap: tokens.spacingVerticalS },
  row: { display: "flex", flexDirection: "column", alignItems: "flex-start" },
  note: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
    overflowWrap: "anywhere",
  },
});

const FEATURES = { tone: "toneReview", substance: "consistencyReview" } as const;

function Row({ row, onManage }: { row: EngineRow; onManage: () => void }): React.ReactNode {
  const styles = useStyles();
  const { model } = row;
  return (
    <div className={styles.row} role="group" aria-label={`${row.label} review`}>
      <Checkbox
        label={row.label}
        checked={row.included && model.phase !== "consent-off"}
        disabled={model.phase !== "ready"}
        onChange={(_event, data) => row.onInclude(data.checked === true)}
      />
      <p className={styles.note}>{aiFeatureDescriptor(FEATURES[row.id]).disclosure}</p>
      {model.showAllow ? (
        <Switch
          checked={false}
          label={`Allow ${row.label}`}
          onChange={(_event, data) => {
            if (data.checked) row.onAllow();
          }}
        />
      ) : model.consentStatus !== null ? (
        <p className={styles.note}>
          {model.consentStatus} ·{" "}
          <Button appearance="transparent" size="small" onClick={onManage}>
            Manage in Settings
          </Button>
        </p>
      ) : null}
      {row.stale === true ? (
        <p role="status" className={styles.note}>
          {`The document or profile changed while ${row.label} was running. Send again for current results.`}
        </p>
      ) : null}
      {row.problem !== undefined ? (
        <>
          <p role="alert" className={styles.note}>
            {`${row.label} did not finish: ${row.problem}`}
          </p>
          <Button size="small" onClick={row.onRetry}>
            {`Try ${row.label} again`}
          </Button>
        </>
      ) : null}
    </div>
  );
}

export default function EngineRunPanel({
  rows,
  running,
  onSend,
  onCancel,
  onConnect,
  onManage,
  onStopRechecks,
  progress,
}: EngineRunPanelProps): React.ReactNode {
  const styles = useStyles();
  const busy = running || rows.some((row) => row.model.phase === "running");
  const connected = rows.some((row) => row.model.phase !== "no-provider");
  const ready = rows.filter((row) => row.included && row.model.phase === "ready");
  const shown = ready[0] ?? rows.find((row) => row.model.destinationLine !== null);
  const words = Math.max(0, ...ready.map((row) => row.words ?? 0));
  const measuring = ready.some((row) => row.words === null);
  const sendable = ready.length > 0 && !measuring;

  return (
    <section className={styles.root} aria-label="AI run panel">
      {rows.map((row) => (
        <Row key={row.id} row={row} onManage={onManage} />
      ))}
      {shown !== undefined && connected ? (
        <div>
          {shown.model.destinationLine !== null ? <p>{shown.model.destinationLine}</p> : null}
          <p className={styles.note}>{shown.model.disclosure}</p>
          <p className={styles.note}>{shown.model.exclusions}</p>
          <p className={styles.note}>{shown.model.durationLine}</p>
          {measuring ? <p className={styles.note}>Measuring the document…</p> : null}
        </div>
      ) : null}
      {busy ? (
        (progress ?? <Button onClick={onCancel}>Cancel review</Button>)
      ) : !connected ? (
        <Button appearance="primary" onClick={onConnect}>
          Connect an AI provider
        </Button>
      ) : ready.length > 0 ? (
        <Button appearance="primary" onClick={onSend} disabled={!sendable}>
          {sendable
            ? `Send ${words.toLocaleString("en-US")} ${words === 1 ? "word" : "words"} and review`
            : "Send and review"}
        </Button>
      ) : null}
      {onStopRechecks !== undefined ? (
        <Button appearance="transparent" size="small" onClick={onStopRechecks}>
          Stop AI re-checks
        </Button>
      ) : null}
    </section>
  );
}
