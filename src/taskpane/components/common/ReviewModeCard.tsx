import React from "react";
import {
  Button,
  Card,
  CardFooter,
  CardHeader,
  Text,
  makeStyles,
  mergeClasses,
  tokens,
} from "@fluentui/react-components";
import { toneForgeIcons, type ToneForgeIconName } from "../../theme/icons";
import { ToneBadge, type StatusTone } from "./StatusBadge";

const useStyles = makeStyles({
  root: {
    width: "100%",
    boxSizing: "border-box",
  },
  title: {
    margin: 0,
  },
  header: {
    alignItems: "flex-start",
  },
  icon: {
    color: tokens.colorBrandForeground1,
    display: "flex",
    alignItems: "center",
  },
  description: {
    color: tokens.colorNeutralForeground2,
  },
  /*
   * The header's action slot is a flex child that will not shrink on its own, so
   * a long status beside a long title pushed the header row wider than the pane.
   * This wrapper is what lets the badge shrink; the badge truncates inside it.
   */
  statusSlot: {
    display: "flex",
    justifyContent: "flex-end",
    /* The repository guard asks for flexWrap on every block that sets
       justifyContent. There is one child here, so it never wraps; the guard is
       stricter than its name suggests. */
    flexWrap: "wrap",
    minWidth: 0,
    maxWidth: "100%",
  },
  statusBadge: {
    maxWidth: "100%",
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  /*
   * Two metadata lines are always present, so every card is the same height and
   * every footer sits at the same offset — whether or not the card has a profile
   * line to show. The placeholder is a non-breaking space: it occupies the line
   * box and says nothing to a reader.
   */
  metadataBlock: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXXS,
    minWidth: 0,
  },
  metadataLine: {
    color: tokens.colorNeutralForeground3,
    display: "block",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  footer: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
  },
});

/** Holds a metadata line's height open when the card has nothing to say in it. */
const EMPTY_LINE = "\u00A0";

export interface ReviewModeCardProps {
  /** The review mode this card launches, used as the accessible name. */
  mode: string;
  title: string;
  description: string;
  icon: ToneForgeIconName;
  status: StatusTone;
  statusText: string;
  profileLabel?: string | undefined;
  metadata?: string | undefined;
  primaryAction: React.ReactNode;
  secondaryAction?: React.ReactNode;
  className?: string | undefined;
}

/**
 * One review mode on the Home command centre (spec §10). The card states the
 * mode, its current status, and the one primary action that moves it forward;
 * a secondary action is optional and never competes with the primary.
 */
export function ReviewModeCard({
  mode,
  title,
  description,
  icon,
  status,
  statusText,
  profileLabel,
  metadata,
  primaryAction,
  secondaryAction,
  className,
}: ReviewModeCardProps): React.ReactNode {
  const styles = useStyles();
  const Icon = toneForgeIcons[icon];
  return (
    <Card className={mergeClasses(styles.root, className)} appearance="subtle" aria-label={mode}>
      <CardHeader
        className={styles.header}
        image={
          <span className={styles.icon} aria-hidden="true">
            <Icon />
          </span>
        }
        header={
          <Text as="h2" weight="semibold" className={styles.title}>
            {title}
          </Text>
        }
        description={
          <Text size={300} className={styles.description}>
            {description}
          </Text>
        }
        action={
          <span className={styles.statusSlot}>
            {/*
              `title` carries the untruncated status. A pill that has to truncate
              at a narrow width still has to be readable somewhere, and hover is
              where the rest of this pane puts the value it cannot fit.
            */}
            <ToneBadge
              tone={status}
              label={statusText}
              title={statusText}
              className={styles.statusBadge}
            />
          </span>
        }
      />
      <div className={styles.metadataBlock}>
        <Text size={200} className={styles.metadataLine} title={profileLabel}>
          {profileLabel ?? EMPTY_LINE}
        </Text>
        <Text size={200} className={styles.metadataLine} title={metadata}>
          {metadata ?? EMPTY_LINE}
        </Text>
      </div>
      <CardFooter className={styles.footer}>
        {primaryAction}
        {secondaryAction}
      </CardFooter>
    </Card>
  );
}

/** Re-exported so a caller can build a card action without a second import. */
export { Button as ReviewModeCardButton };
