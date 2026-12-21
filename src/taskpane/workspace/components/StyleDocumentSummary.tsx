/**
 * Document style summary above the Style lens queue (Batch 23 / R:B2.13).
 *
 * One row per variant group: what the document uses, what the profile expects
 * and a status in words. Non-consistent rows sort first and open their group
 * card; consistent rows are read-only context. No rule ids appear here.
 */
import React from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import type { StyleSummaryRow } from "../presenters/styleGroupSummary";
import { orderSummaryRows } from "../presenters/styleGroupSummary";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalS,
  },
  heading: {
    margin: 0,
    fontSize: tokens.fontSizeBase400,
  },
  list: {
    listStyleType: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXS,
  },
  row: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXXS,
    width: "100%",
    textAlign: "left",
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
    font: "inherit",
  },
  rowButton: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: tokens.spacingVerticalXXS,
    width: "100%",
    height: "auto",
    textAlign: "left",
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
    fontWeight: tokens.fontWeightRegular,
  },
  rowStatic: {
    cursor: "default",
  },
  titleLine: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: tokens.spacingHorizontalXS,
    alignItems: "baseline",
  },
  label: {
    margin: 0,
    fontWeight: tokens.fontWeightSemibold,
  },
  status: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
  },
  text: {
    margin: 0,
    fontSize: tokens.fontSizeBase200,
    overflowWrap: "anywhere",
  },
});

export interface StyleDocumentSummaryProps {
  rows: readonly StyleSummaryRow[];
  selectedKey?: string | null | undefined;
  onSelect: (groupKey: string) => void;
}

export default function StyleDocumentSummary({
  rows,
  selectedKey = null,
  onSelect,
}: StyleDocumentSummaryProps): React.ReactNode {
  const styles = useStyles();
  if (rows.length === 0) return null;
  const ordered = orderSummaryRows(rows);
  return (
    <section className={styles.root} aria-label="Document style summary">
      <h2 className={styles.heading}>Document style</h2>
      <ul className={styles.list}>
        {ordered.map((row) => {
          const selected = row.groupKey === selectedKey;
          const content = (
            <>
              <div className={styles.titleLine}>
                <p className={styles.label}>{row.label}</p>
                <p className={styles.status}>{row.statusLabel}</p>
              </div>
              <p className={styles.text}>{row.documentSummary}</p>
              <p className={styles.text}>{row.profileSummary}</p>
            </>
          );
          return (
            <li key={row.groupKey}>
              {row.consistent ? (
                <div className={`${styles.row} ${styles.rowStatic}`}>{content}</div>
              ) : (
                <Button
                  appearance="secondary"
                  className={styles.rowButton}
                  aria-pressed={selected}
                  onClick={() => onSelect(row.groupKey)}
                >
                  {content}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
