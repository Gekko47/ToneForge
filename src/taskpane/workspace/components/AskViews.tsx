/** Ask an AI about the opinions whose words do not show a change (SB-22, ADR-0203). */
import React from "react";
import { Button } from "@fluentui/react-components";
import { useSheetStyles } from "./sheetStyles";

export interface AskViewsProps {
  /** Earlier opinions the words do not settle. */
  opinions: number;
  /** Opinions that Send takes from the two reports. */
  sends: number;
  phase: "connect" | "allow" | "ready" | "running" | "done";
  destination: string;
  disclosure: string;
  notRead: number;
  failure: string | null;
  onConnect: () => void;
  onAllow: () => void;
  onSend: () => void;
  onStop: () => void;
}

const opinionsOf = (count: number): string => `${count} ${count === 1 ? "opinion" : "opinions"}`;

export default function AskViews(props: AskViewsProps): React.ReactNode {
  const styles = useSheetStyles();
  const { opinions, sends, phase, notRead } = props;
  if (phase === "done") {
    return (
      <p className={styles.note}>
        {notRead === 0
          ? `The AI compared ${opinionsOf(opinions)}.`
          : `The AI compared ${opinionsOf(opinions)}, but left ${notRead} pairs unread.`}
      </p>
    );
  }
  return (
    <section className={styles.tight} aria-label="Ask an AI">
      <p className={styles.text}>
        {`${opinionsOf(opinions)} may have changed. The words alone do not show it.`}
      </p>
      {phase === "connect" ? (
        <p className={styles.note}>An AI can compare them. It needs a second model in Settings.</p>
      ) : (
        <>
          <p className={styles.note}>{props.disclosure}</p>
          <p className={styles.text}>{props.destination}</p>
        </>
      )}
      {props.failure === null ? null : (
        <p role="alert" className={styles.text}>
          {props.failure}
        </p>
      )}
      <div className={styles.row}>
        {phase === "connect" ? (
          <Button onClick={props.onConnect}>Open Settings</Button>
        ) : phase === "allow" ? (
          <Button onClick={props.onAllow}>Allow comparing opinions</Button>
        ) : phase === "ready" ? (
          <Button appearance="primary" onClick={props.onSend}>
            {`Send ${opinionsOf(sends)} and compare`}
          </Button>
        ) : (
          <>
            <p className={styles.note}>Comparing opinions…</p>
            <Button onClick={props.onStop}>Stop</Button>
          </>
        )}
      </div>
    </section>
  );
}
