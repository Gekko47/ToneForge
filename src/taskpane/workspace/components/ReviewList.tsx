/**
 * The findings, *Fix first* then *Worth a look* (findings UX §5.2). Only the
 * first forty rows are in the DOM until the author asks for more.
 */
import React, { useState } from "react";
import { Button, makeStyles, mergeClasses } from "@fluentui/react-components";
import { meaning } from "../../theme/tokens";
import type { ReviewItem } from "../reviewItem";
import { placementOf } from "../resolutions";
import type { ItemStatus } from "../statuses";
import { ENGINE_LABELS } from "../statuses";
import { PRIORITY_WORDS, isMinor, locationOf } from "../words";
import ReviewRow from "./ReviewRow";
import { useSheetStyles } from "./sheetStyles";

export const PAGE_SIZE = 40;

const useStyles = makeStyles({ fixFirst: { color: meaning.fixFirst } });

export interface ReviewListProps {
  /** Already filtered and in order. */
  items: readonly ReviewItem[];
  statuses: Readonly<Record<string, ItemStatus>>;
  /** Name the lens on each row, as the *All* tab does. */
  nameLens: boolean;
  /** Off while tracked editing is off: no row offers a change then. */
  quickFixes: boolean;
  /** A change is being applied; the row buttons wait for it. */
  busy?: boolean | undefined;
  onOpen: (key: string) => void;
  onQuickFix: (key: string) => void;
  onReopen: (key: string) => void;
}

/** The change named on a row's button: exact, safe and preselected only. */
export function quickFixOf(item: ReviewItem): string | undefined {
  const fix = item.resolutions.find(
    (entry) => entry.oneClick === true && entry.enabled && placementOf(entry) === "decision",
  );
  return fix === undefined ? undefined : (fix.shortLabel ?? fix.label);
}

export default function ReviewList({
  items,
  statuses,
  nameLens,
  quickFixes,
  busy = false,
  onOpen,
  onQuickFix,
  onReopen,
}: ReviewListProps): React.ReactNode {
  const styles = useSheetStyles();
  const colours = useStyles();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const shown = items.slice(0, limit);
  const groups = (["high", "medium", "low"] as const).flatMap((level) => {
    const members = shown.filter((item) =>
      level === "low" ? isMinor(item) : item.priority === level,
    );
    return members.length === 0 ? [] : [{ level, title: PRIORITY_WORDS[level], members }];
  });
  return (
    <div className={styles.tight}>
      {groups.map((group) => (
        <div key={group.title} className={styles.tight}>
          <h2 className={mergeClasses(styles.heading, group.level === "high" && colours.fixFirst)}>
            {group.title}
          </h2>
          <ul className={styles.list}>
            {group.members.map((item) => (
              <ReviewRow
                key={item.key}
                itemKey={item.key}
                headline={item.headline}
                location={
                  nameLens
                    ? `${ENGINE_LABELS[item.engine]} · ${locationOf(item)}`
                    : locationOf(item)
                }
                level={group.level}
                status={statuses[item.key] ?? "open"}
                quickFix={quickFixes ? quickFixOf(item) : undefined}
                busy={busy}
                onOpen={onOpen}
                onQuickFix={onQuickFix}
                onReopen={onReopen}
              />
            ))}
          </ul>
        </div>
      ))}
      {items.length > shown.length ? (
        <div className={styles.row}>
          <Button onClick={() => setLimit(limit + PAGE_SIZE)}>
            {`Show ${Math.min(PAGE_SIZE, items.length - shown.length)} more`}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
