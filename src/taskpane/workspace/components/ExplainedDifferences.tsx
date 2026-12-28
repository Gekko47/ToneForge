/** Differences that were considered and not raised. Not findings. */
import React from "react";
import { makeStyles, tokens } from "@fluentui/react-components";
import { readable } from "../words";

const useStyles = makeStyles({
  list: {
    margin: 0,
    paddingLeft: tokens.spacingHorizontalL,
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXS,
    overflowWrap: "anywhere",
  },
  text: { margin: 0 },
});

export interface ExplainedEntry {
  reason: string;
  left: { section: string; excerpt: string };
  right: { section: string; excerpt: string };
}

export default function ExplainedDifferences({
  entries,
}: {
  entries: readonly ExplainedEntry[];
}): React.ReactNode {
  const styles = useStyles();
  if (entries.length === 0) return null;
  return (
    <ul className={styles.list}>
      {entries.map((entry, index) => (
        <li key={index}>
          <p className={styles.text}>{entry.reason}</p>
          {[entry.left, entry.right].map((side, position) => (
            <p key={position} className={styles.text}>
              {side.section.length > 0 ? `${side.section}: ` : ""}
              {readable(side.excerpt)}
            </p>
          ))}
        </li>
      ))}
    </ul>
  );
}
