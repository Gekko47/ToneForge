import React from "react";
import { makeStyles, tokens } from "@fluentui/react-components";
import { Breadcrumb, type BreadcrumbProps } from "./Breadcrumb";
import { PageContainer } from "./PageContainer";
import { useFocusKeeper } from "./useFocusKeeper";

const useStyles = makeStyles({
  /* The one side margin every page shares, level with the header's. */
  body: {
    paddingLeft: tokens.spacingHorizontalL,
    paddingRight: tokens.spacingHorizontalL,
    /* An open sheet has its own way back. Two would leave the reader to guess. */
    "&:has([data-sheet]) [data-breadcrumb]": { display: "none" },
  },
});

export interface AppShellProps {
  /** The application header: brand, navigation, and the active profile indicator. */
  header: React.ReactNode;
  /** The way back to the page that opened Profile or Settings. */
  back?: BreadcrumbProps | undefined;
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
 */
export function AppShell({ header, back, children }: AppShellProps): React.ReactNode {
  const styles = useStyles();
  useFocusKeeper();
  return (
    <main className="tf-app-main">
      <PageContainer>
        {header}
        <PageContainer className={styles.body}>
          {back === undefined ? null : <Breadcrumb {...back} />}
          {children}
        </PageContainer>
      </PageContainer>
    </main>
  );
}
