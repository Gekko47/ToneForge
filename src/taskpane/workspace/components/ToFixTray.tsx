/**
 * The to-fix tray: queue header, one-expanded-at-a-time cards and copy log
 * (v2 §3.1/§3.2).
 *
 * Which card is expanded is local to the tray, so opening a second card closes
 * the first and invoking the same toggle closes it. Resolution clicks and log
 * copies leave through injected callbacks; no engine or store is reached here.
 */
import React, { useState } from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import type { ReviewItem } from "../reviewItem";
import type { ResolutionOption } from "../resolutions";
import { isResolvedStatus, type ItemStatus } from "../statuses";
import RelatedChips from "./RelatedChips";
import ReviewItemCard from "./ReviewItemCard";
import { DisclosurePanel } from "../../components/common";
import { buildReviewLog } from "./ReviewLog";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalS,
  },
  header: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: tokens.spacingHorizontalXS,
  },
  title: {
    margin: 0,
    fontWeight: tokens.fontWeightSemibold,
  },
  counts: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
  },
  list: {
    listStyleType: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXS,
  },
  empty: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
  },
});

export interface ToFixTrayProps {
  /** Heading and region name. */
  title?: string | undefined;
  items: readonly ReviewItem[];
  statuses: Readonly<Record<string, ItemStatus>>;
  notes?: Readonly<Record<string, string>> | undefined;
  onResolution: (item: ReviewItem, resolution: ResolutionOption) => void;
  onCopyLog: (text: string) => void;
  /** Shown instead of applying immediately when tracked editing is off. */
  oneClickConfirmation?: string | null | undefined;
  renderPanel?: ((item: ReviewItem) => React.ReactNode) | undefined;
  onRestore?: ((key: string) => void) | undefined;
  /** Controlled expansion (the style summary opens a group card). */
  expandedKey?: string | null | undefined;
  onExpandedKeyChange?: ((key: string | null) => void) | undefined;
}

interface ItemGroup {
  readonly title: string | null;
  readonly collapsed: boolean;
  readonly items: ReviewItem[];
}

/** Unsectioned items first, then each section; collapsed sections last. */
function groupItems(items: readonly ReviewItem[]): ItemGroup[] {
  const groups = new Map<string, ItemGroup>();
  items.forEach((item) => {
    const title = item.section?.title ?? null;
    const key = title ?? "";
    const group = groups.get(key);
    if (group === undefined) {
      groups.set(key, { title, collapsed: item.section?.collapsed ?? false, items: [item] });
    } else group.items.push(item);
  });
  const rank = (group: ItemGroup): number => (group.title === null ? 0 : group.collapsed ? 2 : 1);
  return [...groups.values()].sort((a, b) => rank(a) - rank(b));
}

export default function ToFixTray({
  title = "To fix",
  items,
  statuses,
  notes,
  onResolution,
  onCopyLog,
  oneClickConfirmation = null,
  renderPanel,
  onRestore,
  expandedKey: controlledExpandedKey,
  onExpandedKeyChange,
}: ToFixTrayProps): React.ReactNode {
  const styles = useStyles();
  const [internalExpandedKey, setInternalExpandedKey] = useState<string | null>(null);
  const expandedKey =
    controlledExpandedKey === undefined ? internalExpandedKey : controlledExpandedKey;

  let resolved = 0;
  items.forEach((item) => {
    if (isResolvedStatus(statuses[item.key] ?? "open")) resolved += 1;
  });
  const open = items.length - resolved;

  function toggle(key: string): void {
    const next = expandedKey === key ? null : key;
    if (onExpandedKeyChange === undefined) setInternalExpandedKey(next);
    else onExpandedKeyChange(next);
  }

  return (
    <section className={styles.root} aria-label={title}>
      <div className={styles.header}>
        <p className={styles.title}>{title}</p>
        <p className={styles.counts}>{`${open} open · ${resolved} resolved`}</p>
        <Button
          appearance="secondary"
          size="small"
          onClick={() => onCopyLog(buildReviewLog({ items, statuses, notes }))}
        >
          Copy log
        </Button>
      </div>
      {items.length === 0 ? <p className={styles.empty}>Nothing to fix.</p> : null}
      {groupItems(items).map((group) => {
        const list = (
          <ul className={styles.list}>
            {group.items.map((item) => (
              <li key={item.key}>
                <ReviewItemCard
                  item={item}
                  status={statuses[item.key] ?? "open"}
                  note={notes?.[item.key]}
                  expanded={expandedKey === item.key}
                  onToggle={toggle}
                  onResolution={onResolution}
                  oneClickConfirmation={oneClickConfirmation}
                  panel={renderPanel?.(item)}
                  related={
                    item.related.length === 0 ? null : (
                      <RelatedChips refs={item.related} onOpen={toggle} />
                    )
                  }
                  onRestore={onRestore}
                />
              </li>
            ))}
          </ul>
        );
        const heading = `${group.title} (${group.items.length})`;
        if (group.title === null) return <React.Fragment key="">{list}</React.Fragment>;
        return group.collapsed ? (
          <DisclosurePanel key={group.title} title={heading}>
            {list}
          </DisclosurePanel>
        ) : (
          <React.Fragment key={group.title}>
            <h3 className={styles.title}>{heading}</h3>
            {list}
          </React.Fragment>
        );
      })}
    </section>
  );
}
