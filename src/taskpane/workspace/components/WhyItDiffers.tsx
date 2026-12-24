/** Rung 1: what differs and why it matters, before any action is offered. */
import React from "react";
import { makeStyles, tokens } from "@fluentui/react-components";
import type { ReviewPassage } from "../reviewItem";
import PassagePair from "./PassagePair";

const useStyles = makeStyles({
  text: { margin: 0, overflowWrap: "anywhere" },
  note: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
  },
});

export interface WhyItDiffersProps {
  summary: string;
  whyItMatters?: string | undefined;
  note?: string | undefined;
  passages: readonly ReviewPassage[];
}

export default function WhyItDiffers({
  summary,
  whyItMatters,
  note,
  passages,
}: WhyItDiffersProps): React.ReactNode {
  const styles = useStyles();
  return (
    <>
      <p className={styles.text}>{summary}</p>
      {whyItMatters !== undefined ? (
        <p className={styles.text}>
          <strong>Why it matters:</strong> {whyItMatters}
        </p>
      ) : null}
      {note !== undefined && note.trim().length > 0 ? (
        <p className={styles.note}>Note: {note}</p>
      ) : null}
      {passages.length > 0 ? <PassagePair passages={[...passages]} /> : null}
    </>
  );
}
