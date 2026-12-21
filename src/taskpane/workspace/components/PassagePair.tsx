/**
 * The side-by-side passage comparison shared by every review card (v2 §3.2).
 *
 * "This passage" and "Compared with" sit in two columns when the pane has room
 * and stack beneath 360 px, where two columns of prose would be one word wide.
 * Reading needs no action and sends nothing.
 */
import React from "react";
import { makeStyles, tokens } from "@fluentui/react-components";
import type { PassageRole, ReviewPassage } from "../reviewItem";

const ROLE_HEADINGS: Readonly<Record<PassageRole, string>> = {
  this: "This passage",
  compared: "Compared with",
  other: "Other passage",
};

const useStyles = makeStyles({
  root: {
    marginTop: tokens.spacingVerticalS,
  },
  pair: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
    gap: tokens.spacingHorizontalM,
    "@media (max-width: 359px)": {
      gridTemplateColumns: "minmax(0, 1fr)",
    },
  },
  passage: {
    minWidth: 0,
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
  },
  role: {
    margin: 0,
    fontWeight: tokens.fontWeightSemibold,
  },
  label: {
    margin: 0,
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
  },
  excerpt: {
    margin: `${tokens.spacingVerticalXS} 0 0`,
    overflowWrap: "anywhere",
    whiteSpace: "pre-wrap",
  },
});

export interface PassagePairProps {
  passages: readonly ReviewPassage[];
}

export default function PassagePair({ passages }: PassagePairProps): React.ReactNode {
  const styles = useStyles();
  if (passages.length === 0) return null;
  return (
    <section className={styles.root} aria-label="Passage comparison">
      <div className={styles.pair}>
        {passages.map((passage, index) => {
          const locatorLabel =
            passage.locator.label !== undefined && passage.locator.label !== passage.label
              ? ` · ${passage.locator.label}`
              : "";
          return (
            <div key={`${passage.role}-${index}`} className={styles.passage}>
              <p className={styles.role}>{ROLE_HEADINGS[passage.role]}</p>
              <p className={styles.label}>
                {passage.label}
                {locatorLabel}
              </p>
              <blockquote className={styles.excerpt}>{passage.excerpt}</blockquote>
            </div>
          );
        })}
      </div>
    </section>
  );
}
