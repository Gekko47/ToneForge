/**
 * One finding in the list: at most three text lines and one inline button.
 * Memoised with stable callbacks, so progress ticks do not render rows.
 */
import React from "react";
import { Badge, Button, makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import { meaning } from "../../theme/tokens";
import type { ItemStatus } from "../statuses";
import { ITEM_STATUS_LABELS } from "../statuses";
import { useSheetStyles } from "./sheetStyles";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: tokens.spacingVerticalXXS,
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
    paddingBottom: tokens.spacingVerticalS,
    borderLeft: "3px solid transparent",
    paddingLeft: tokens.spacingHorizontalS,
  },
  high: { borderLeftColor: meaning.fixFirst },
  medium: { borderLeftColor: meaning.differsBar },
  /* High contrast draws transparent borders, and a minor row has no bar. */
  low: { "@media (forced-colors: active)": { borderLeftColor: "Canvas" } },
  open: {
    display: "flex",
    justifyContent: "space-between",
    flexWrap: "wrap",
    alignItems: "center",
    gap: tokens.spacingHorizontalXS,
    width: "100%",
    height: "auto",
    minHeight: "32px",
    padding: 0,
    /* High contrast draws the border, so the words need room inside it. */
    "@media (forced-colors: active)": { padding: "4px 8px" },
    textAlign: "left",
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
  },
  words: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    /* Takes the rest of the row, so the chevron stays beside it, not below. */
    flex: "1 1 0",
    minWidth: 0,
  },
  headline: {
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: "2",
    overflow: "hidden",
    overflowWrap: "anywhere",
    fontWeight: tokens.fontWeightSemibold,
  },
  where: {
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightRegular,
    overflow: "hidden",
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: "1",
    overflowWrap: "anywhere",
  },
});

export interface ReviewRowProps {
  itemKey: string;
  headline: string;
  /** "Substance · Section 2 and 5.2"; the lens name is left out on a lens tab. */
  location: string;
  /** Decides the bar: red to fix first, amber for worth a look, none for minor. */
  level: "high" | "medium" | "low";
  status: ItemStatus;
  quickFix?: string | undefined;
  busy?: boolean | undefined;
  onOpen: (key: string) => void;
  onQuickFix: (key: string) => void;
  onReopen: (key: string) => void;
}

function ReviewRow({
  itemKey,
  headline,
  location,
  level,
  status,
  quickFix,
  busy = false,
  onOpen,
  onQuickFix,
  onReopen,
}: ReviewRowProps): React.ReactNode {
  const styles = useStyles();
  const shared = useSheetStyles();
  const reopen = status === "acknowledged" || status === "notAnIssue";
  return (
    <li className={mergeClasses(styles.root, styles[level])} data-row={itemKey} data-level={level}>
      <Button appearance="transparent" className={styles.open} onClick={() => onOpen(itemKey)}>
        <span className={styles.words}>
          {level === "high" ? <span className="sr-only">Fix first: </span> : null}
          <span className={styles.headline}>{headline}</span>
          {/* Read out as one name, so the two lines need a stop between them. */}
          <span className="sr-only">. </span>
          <span className={styles.where}>{location}</span>
        </span>
        <span aria-hidden="true">›</span>
      </Button>
      {status === "open" ? null : (
        <div className={shared.row}>
          <Badge appearance="outline" shape="rounded" color="informative">
            {ITEM_STATUS_LABELS[status]}
          </Badge>
          {reopen ? (
            <Button appearance="subtle" className={shared.quiet} onClick={() => onReopen(itemKey)}>
              Reopen
            </Button>
          ) : null}
        </div>
      )}
      {status === "open" && quickFix !== undefined ? (
        <Button
          className={shared.natural}
          disabledFocusable={busy}
          onClick={() => onQuickFix(itemKey)}
        >
          {quickFix}
        </Button>
      ) : null}
    </li>
  );
}

export default React.memo(ReviewRow);
