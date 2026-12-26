/**
 * Coverage notice in plain words (v2 W2.3).
 *
 * States what was and was not examined, using counts for sampled, failed,
 * skipped, excluded and unknown-purpose text rather than technical categories.
 */
import React from "react";
import { makeStyles, tokens } from "@fluentui/react-components";

export interface CoverageCounts {
  sampled?: number | undefined;
  failed?: number | undefined;
  skipped?: number | undefined;
  excluded?: number | undefined;
  unknownPurpose?: number | undefined;
}

export interface CoverageNoticeProps {
  examined: number;
  /** Left out where the whole is not known: no total and no "everything" is then claimed. */
  total?: number | undefined;
  counts?: CoverageCounts | undefined;
  /** Region label; defaults to "Coverage" for the single-lens page. */
  ariaLabel?: string | undefined;
}

interface CountLine {
  key: keyof CoverageCounts;
  label: string;
}

const COUNT_LINES: readonly CountLine[] = [
  { key: "sampled", label: "sampled" },
  { key: "failed", label: "failed" },
  { key: "skipped", label: "skipped" },
  { key: "excluded", label: "excluded" },
  { key: "unknownPurpose", label: "unknown purpose" },
];

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
  },
  heading: {
    margin: 0,
    fontWeight: tokens.fontWeightSemibold,
  },
  line: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
  },
});

export default function CoverageNotice({
  examined,
  total,
  counts,
  ariaLabel = "Coverage",
}: CoverageNoticeProps): React.ReactNode {
  const styles = useStyles();
  const lines = COUNT_LINES.filter((entry) => (counts?.[entry.key] ?? 0) > 0);
  const clean = total !== undefined && lines.length === 0 && examined >= total;
  return (
    <section className={styles.root} aria-label={ariaLabel}>
      <h3 className={styles.heading}>{ariaLabel}</h3>
      {total === undefined ? null : (
        <p className={styles.line}>{`Examined ${examined} of ${total} parts.`}</p>
      )}
      {lines.map((entry) => (
        <p key={entry.key} className={styles.line}>
          {`${counts?.[entry.key] ?? 0} ${entry.label}`}
        </p>
      ))}
      {clean ? <p className={styles.line}>Everything in scope was examined.</p> : null}
    </section>
  );
}
