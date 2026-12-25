import React from "react";
import { makeStyles, tokens } from "@fluentui/react-components";
import { PageContainer } from "./PageContainer";

const useStyles = makeStyles({
  /* The one side margin every page shares, level with the header's. */
  body: {
    paddingLeft: tokens.spacingHorizontalL,
    paddingRight: tokens.spacingHorizontalL,
  },
});

export interface AppShellProps {
  /** The application header: brand, navigation, and the active profile indicator. */
  header: React.ReactNode;
  children: React.ReactNode;
}

/**
 * The one shell every page renders inside (spec §2, §5.3).
 *
 * It owns the single `<main>` landmark, the header slot, and the full-bleed page
 * body. The pane's persistent live region lives above the shells in
 * `AnnouncementProvider`, so navigation and shell switches never drop it and a
 * page cannot accidentally become the only owner of it. A page renders its
 * content as `children`, and the shell gives them the pane's one side margin.
 *
 * The header is rendered inside the [`PageContainer`](./PageContainer.tsx:32)
 * (a flex-column `<div>`) so the PageContainer's `gap` separates it from the
 * page content below. The body is a single PageContainer here rather than one
 * per page: the pages used to each wrap themselves in `.tf-card`, which nested
 * a second padded card inside this one. A page adds no side padding of its own.
 *
 * ponytail: routing still lives in `shell/PaneRouter.tsx`. Extracting it into the
 * shell is deferred to the Home and surfaces phases, where the two render
 * functions collapse into one. The gate for this phase is the navigation and
 * the labels, both of which this shell serves.
 */
export function AppShell({ header, children }: AppShellProps): React.ReactNode {
  const styles = useStyles();
  return (
    <main className="tf-app-main" tabIndex={0}>
      <PageContainer>
        {header}
        <PageContainer className={styles.body}>{children}</PageContainer>
      </PageContainer>
    </main>
  );
}
