import React from "react";
import { makeStyles, mergeClasses, tokens } from "@fluentui/react-components";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalL,
    width: "100%",
    boxSizing: "border-box",
  },
});

export interface PageContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

/**
 * A column with the pane's vertical rhythm.
 *
 * It adds no horizontal inset of its own: the shell applies the one side margin
 * to the page body, so the header bar can still reach the pane's edges.
 *
 * It is a plain `<div>`, not a `<main>`: the shell owns the single `<main>`
 * landmark, and a page that rendered its own would nest two. Extra attributes
 * (`data-page`, `aria-*`) pass straight through, which is how a page keeps the
 * hooks its tests and the arrival mapping rely on.
 */
export function PageContainer({
  children,
  className,
  ...rest
}: PageContainerProps): React.ReactNode {
  const styles = useStyles();
  return (
    <div className={mergeClasses(styles.root, className)} {...rest}>
      {children}
    </div>
  );
}
