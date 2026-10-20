import React from "react";
import { Divider, makeStyles, mergeClasses, Text, tokens } from "@fluentui/react-components";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalS,
  },
  header: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: tokens.spacingHorizontalM,
    flexWrap: "wrap",
  },
  heading: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXXS,
    minWidth: 0,
  },
  description: {
    color: tokens.colorNeutralForeground2,
  },
  action: {
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
  },
  body: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalS,
  },
});

export interface SectionProps {
  title?: string;
  description?: string;
  /**
   * A passive state display — a pill, a count — placed in the header before the
   * controls. Kept separate from `action` so a section can show where it stands
   * without also implying that reading it does anything.
   */
  aside?: React.ReactNode;
  action?: React.ReactNode;
  /**
   * Draw a rule above this section.
   *
   * A page of five stacked sections reads as one long block otherwise, and the
   * alternative — a horizontal rule hand-placed between components — is the
   * arbitrary layout system §27 set out to remove. Opt in per section, so the
   * first one on a page does not open with a stray line.
   */
  divider?: boolean;
  children: React.ReactNode;
  className?: string | undefined;
}

/**
 * The shared section (spec §27).
 *
 * A titled region with a consistent vertical rhythm, so pages stop using
 * arbitrary horizontal rules as their layout system. The heading is an `<h2>`,
 * one level below the page header's `<h1>`, and the header row is omitted
 * entirely when there is nothing to put in it.
 */
export function Section({
  title,
  description,
  aside,
  action,
  divider = false,
  children,
  className,
}: SectionProps): React.ReactNode {
  const styles = useStyles();
  const hasHeader = Boolean(title) || Boolean(description) || Boolean(aside) || Boolean(action);
  return (
    <section className={mergeClasses(styles.root, className)}>
      {divider ? <Divider /> : null}
      {hasHeader ? (
        <div className={styles.header}>
          <div className={styles.heading}>
            {title ? (
              <Text as="h2" size={400} weight="semibold" block>
                {title}
              </Text>
            ) : null}
            {description ? (
              <Text size={300} block className={styles.description}>
                {description}
              </Text>
            ) : null}
          </div>
          {aside ? <div className={styles.action}>{aside}</div> : null}
          {action ? <div className={styles.action}>{action}</div> : null}
        </div>
      ) : null}
      <div className={styles.body}>{children}</div>
    </section>
  );
}
