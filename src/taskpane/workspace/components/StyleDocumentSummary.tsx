/**
 * The *Document style* sheet's rows (Batch 23 / R:B2.13).
 *
 * One row per variant group: what the document uses, what the profile expects
 * and a status in words. Non-consistent rows sort first and open their group
 * card; consistent rows are read-only context. No rule ids appear here.
 */
import React from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import type { StyleSummaryRow } from "../presenters/styleGroupSummary";
import { orderSummaryRows, UPDATE_PROFILE_LABEL } from "../presenters/styleGroupSummary";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalS,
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
    boxSizing: "border-box",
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
    alignItems: "stretch",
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
  rowActions: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: tokens.spacingVerticalXXS,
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
  onUpdateProfile?: (groupKey: string) => void | Promise<void>;
}

export default function StyleDocumentSummary({
  rows,
  selectedKey = null,
  onSelect,
  onUpdateProfile,
}: StyleDocumentSummaryProps): React.ReactNode {
  const styles = useStyles();
  if (rows.length === 0) return null;
  const ordered = orderSummaryRows(rows);
  return (
    <section className={styles.root} aria-label="Document style summary">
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
              {row.profileSummary.length === 0 ? null : (
                <p className={styles.text}>{row.profileSummary}</p>
              )}
            </>
          );
          const rowContent = row.consistent ? (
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
          );
          const update = onUpdateProfile === undefined ? undefined : row.updateProfile;
          const updateEnabled = update?.available === true;
          const updateReason = updateEnabled
            ? undefined
            : (update?.unavailableReason ?? "This choice is unavailable.");
          const reasonId = `update-profile-reason-${row.groupKey}`;
          return (
            <li key={row.groupKey} className={update === undefined ? undefined : styles.rowActions}>
              {rowContent}
              {update === undefined ? null : (
                <>
                  <Button
                    appearance="secondary"
                    disabled={!updateEnabled}
                    {...(updateEnabled ? {} : { "aria-describedby": reasonId })}
                    onClick={() => {
                      void onUpdateProfile?.(row.groupKey);
                    }}
                  >
                    {UPDATE_PROFILE_LABEL}
                  </Button>
                  {updateEnabled ? null : (
                    <p id={reasonId} className={styles.text}>
                      {updateReason}
                    </p>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
