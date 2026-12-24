/**
 * The shared review card shell every lens renders (v2 §3.2).
 *
 * The card is controlled: the tray decides which single item is expanded, so
 * opening one closes the others. Collapsed, it shows the headline, engine,
 * priority and confidence in words with icons, and status. Expanded, it adds
 * the comparison, why it matters, the resolution bar, the related-chips slot
 * and collapsed technical details. Keyboard order follows reading order and
 * expansion is announced through the pane's one live region.
 */
import React, { useId } from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { toneForgeIcons } from "../../theme/icons";
import { useShellAnnouncementOnChange } from "../../shell/announcementContext";
import { DisclosurePanel } from "../../components/common";
import type { Confidence, ReviewItem, ReviewPriority } from "../reviewItem";
import type { ResolutionOption } from "../resolutions";
import { ENGINE_LABELS, ITEM_STATUS_LABELS, type ItemStatus } from "../statuses";
import WhyItDiffers from "./WhyItDiffers";
import PositionSummary from "./PositionSummary";
import ResolutionBar from "./ResolutionBar";

export const PRIORITY_META: Readonly<
  Record<ReviewPriority, { label: string; icon: keyof typeof toneForgeIcons }>
> = {
  high: { label: "High priority", icon: "warning" },
  medium: { label: "Medium priority", icon: "info" },
  low: { label: "Low priority", icon: "info" },
  info: { label: "For information", icon: "info" },
};

export const CONFIDENCE_META: Readonly<
  Record<Confidence, { label: string; icon: keyof typeof toneForgeIcons }>
> = {
  high: { label: "High confidence", icon: "success" },
  moderate: { label: "Moderate confidence", icon: "info" },
  low: { label: "Low confidence", icon: "info" },
};

const useStyles = makeStyles({
  card: {
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXXS,
  },
  header: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: tokens.spacingHorizontalXS,
  },
  headerButton: {
    justifyContent: "flex-start",
    flexWrap: "wrap",
    textAlign: "left",
    fontWeight: tokens.fontWeightSemibold,
    height: "auto",
    minHeight: 0,
    padding: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalXS}`,
    whiteSpace: "normal",
  },
  headline: {
    overflowWrap: "anywhere",
  },
  meta: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: tokens.spacingHorizontalXS,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
  },
  metaItem: {
    display: "inline-flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalXXS,
  },
  icon: {
    flexShrink: 0,
  },
  body: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXS,
    marginTop: tokens.spacingVerticalXS,
  },
  text: {
    margin: 0,
    overflowWrap: "anywhere",
  },
  note: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
  },
  related: {
    display: "flex",
    flexWrap: "wrap",
    gap: tokens.spacingHorizontalXS,
  },
  details: {
    marginTop: tokens.spacingVerticalXS,
  },
  detailText: {
    margin: 0,
    overflowWrap: "anywhere",
  },
  detailList: {
    margin: `${tokens.spacingVerticalXS} 0 0`,
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr)",
    columnGap: tokens.spacingHorizontalS,
    rowGap: tokens.spacingVerticalXXS,
  },
  detailTerm: {
    margin: 0,
    fontWeight: tokens.fontWeightSemibold,
  },
  detailValue: {
    margin: 0,
    overflowWrap: "anywhere",
  },
});

export interface ReviewItemCardProps {
  item: ReviewItem;
  status: ItemStatus;
  note?: string | undefined;
  expanded: boolean;
  onToggle: (key: string) => void;
  onResolution: (item: ReviewItem, resolution: ResolutionOption) => void;
  /** Related-finding chips, supplied by a later batch's presenter. */
  related?: React.ReactNode;
  /** Shown instead of applying immediately when tracked editing is off. */
  oneClickConfirmation?: string | null | undefined;
  /** The replacement box, when the author has asked for it. */
  panel?: React.ReactNode;
  /** Puts an acknowledged or dismissed item back in the queue. */
  onRestore?: ((key: string) => void) | undefined;
}

export default function ReviewItemCard({
  item,
  status,
  note,
  expanded,
  onToggle,
  onResolution,
  related,
  oneClickConfirmation = null,
  panel,
  onRestore,
}: ReviewItemCardProps): React.ReactNode {
  const styles = useStyles();
  const baseId = useId().replace(/:/g, "");
  const panelId = `review-item-panel-${baseId}`;
  const priority = PRIORITY_META[item.priority];
  const PriorityIcon = toneForgeIcons[priority.icon];
  const confidence = item.confidence === undefined ? null : CONFIDENCE_META[item.confidence];
  const ConfidenceIcon = confidence === null ? null : toneForgeIcons[confidence.icon];
  const ToggleIcon = expanded ? toneForgeIcons.collapse : toneForgeIcons.expand;

  useShellAnnouncementOnChange(expanded ? `${item.headline} expanded` : null);

  return (
    <article className={styles.card} aria-label={item.headline}>
      <div className={styles.header}>
        <Button
          appearance="transparent"
          className={styles.headerButton}
          aria-expanded={expanded}
          {...(expanded ? { "aria-controls": panelId } : {})}
          icon={<ToggleIcon aria-hidden="true" className={styles.icon} />}
          onClick={() => onToggle(item.key)}
        >
          <span className={styles.headline}>{item.headline}</span>
        </Button>
      </div>

      <p className={styles.meta}>
        <span className={styles.metaItem}>{ENGINE_LABELS[item.engine]}</span>
        <span aria-hidden="true">·</span>
        <span className={styles.metaItem}>
          <PriorityIcon aria-hidden="true" className={styles.icon} />
          {priority.label}
        </span>
        {confidence !== null && ConfidenceIcon !== null ? (
          <>
            <span aria-hidden="true">·</span>
            <span className={styles.metaItem}>
              <ConfidenceIcon aria-hidden="true" className={styles.icon} />
              {confidence.label}
            </span>
          </>
        ) : null}
        <span aria-hidden="true">·</span>
        <span className={styles.metaItem}>{ITEM_STATUS_LABELS[status]}</span>
      </p>

      {expanded ? (
        <div id={panelId} className={styles.body}>
          <WhyItDiffers
            summary={item.summary}
            whyItMatters={item.whyItMatters}
            note={note}
            passages={item.passages}
          />
          {item.comparison !== undefined ? <PositionSummary comparison={item.comparison} /> : null}
          <ResolutionBar
            itemKey={item.key}
            resolutions={item.resolutions}
            onSelect={(resolution) => onResolution(item, resolution)}
            oneClickConfirmation={oneClickConfirmation}
          />
          {panel}
          {onRestore !== undefined && (status === "acknowledged" || status === "notAnIssue") ? (
            <Button appearance="secondary" onClick={() => onRestore(item.key)}>
              Restore
            </Button>
          ) : null}
          {related !== undefined && related !== null ? (
            <div className={styles.related}>{related}</div>
          ) : null}
          {item.details !== undefined ? (
            <div className={styles.details}>
              <DisclosurePanel title={item.details.title ?? "Details"}>
                {item.details.text !== undefined ? (
                  <p className={styles.detailText}>{item.details.text}</p>
                ) : null}
                {item.details.rows !== undefined && item.details.rows.length > 0 ? (
                  <dl className={styles.detailList}>
                    {item.details.rows.map((row, index) => (
                      <React.Fragment key={`${row.label}-${index}`}>
                        <dt className={styles.detailTerm}>{row.label}</dt>
                        <dd className={styles.detailValue}>{row.value}</dd>
                      </React.Fragment>
                    ))}
                  </dl>
                ) : null}
              </DisclosurePanel>
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
