import React from "react";
import { Button, Text, makeStyles, tokens } from "@fluentui/react-components";
import type { TaskPaneDestination } from "../shell/AppHeader";
import { ReviewModeCard } from "../components/common/ReviewModeCard";
import { StatePill } from "../components/common/StatePill";
import { statusTone } from "../components/common/StatusBadge";
import { computeHomeCards, type HomeState } from "./homeState";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalL,
  },
  cards: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalM,
  },
  attention: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: tokens.spacingHorizontalM,
    /* The remedy button drops below the sentence rather than pushing the row
       wider than the pane (spec §33). */
    flexWrap: "wrap",
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    backgroundColor: tokens.colorNeutralBackground2,
    borderRadius: tokens.borderRadiusMedium,
  },
  attentionText: {
    color: tokens.colorNeutralForeground2,
  },
  setupCard: {
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: tokens.spacingHorizontalM,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    backgroundColor: tokens.colorNeutralBackground1,
    borderRadius: tokens.borderRadiusMedium,
    border: `1px solid ${tokens.colorNeutralStroke1}`,
  },
  setupItems: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalS,
  },
  /*
   * The remedy button sits under its text at every width, not beside it until
   * the row happens to wrap. Beside-the-text needed a 220 px flex basis to look
   * right, and a 220 px floor is wider than a docked pane can be — so the row
   * only looked correct in the one width where wrapping had already happened.
   */
  setupItem: {
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: tokens.spacingVerticalXS,
  },
  setupItemContent: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXXS,
    minWidth: 0,
  },
  setupItemLabel: {
    color: tokens.colorNeutralForeground1,
    fontWeight: 600,
  },
  setupText: {
    color: tokens.colorNeutralForeground2,
    minWidth: 0,
    overflowWrap: "anywhere",
  },
});

/**
 * Split a setup item's `Page → Control` path into the two things the row shows.
 *
 * `SetupItem.control` is already written that way, because it is how a user
 * names the control out loud and how Troubleshooting cites it. The row shows the
 * page and the button shows the control, so the two together carry the path once
 * — rather than the button saying "Set up", which names no control at all and
 * told the user nothing about where they were about to land.
 */
function setupControl(control: string): { page: string; label: string } {
  const parts = control.split("→").map((part) => part.trim());
  const label = parts.at(-1) ?? control;
  return { page: parts.length > 1 ? (parts[0] ?? label) : label, label };
}

export interface HomeProps {
  /** The raw pane state, computed by the caller. */
  state: HomeState;
  onNavigate: (destination: TaskPaneDestination) => void;
}

/**
 * The Home command centre (spec §8–§13, plan §6).
 *
 * It reads existing state only — no Home-owned storage, no auto-start. Three
 * `ReviewModeCard`s present the review modes with their current status and the
 * one primary action that moves each forward. An attention line surfaces
 * staleness. An unobtrusive setup card appears only when configuration is
 * incomplete.
 *
 * The two active profiles are named once, on the cards that use them. An
 * "Active styles" section repeated the same two facts a third time — the header
 * markers already carry both — so a reader saw the same profile name twice on
 * one page and could not tell which mention was the live one (§15.1.7, one
 * statement per fact).
 *
 * The state mapping lives in [`homeState.ts`](./homeState.ts) so it is testable
 * without a host.
 */
export default function Home({ state, onNavigate }: HomeProps): React.ReactNode {
  const styles = useStyles();
  const cards = computeHomeCards(state);

  return (
    <div className={styles.root} data-page="home">
      {/*
        One statement of the page's own state. It sits above the cards because it
        is a fact about all three of them, and it is the counterpart to the setup
        card below: a page that only ever speaks when something is wrong leaves a
        configured user unable to tell whether anything is still missing.
      */}
      {state.setup.complete ? (
        <div>
          <StatePill
            value="Ready"
            tone={statusTone("Ready")}
            meaning="Everything required is set up."
            impact="Every review mode below is available."
          />
        </div>
      ) : null}

      <div className={styles.cards}>
        <ReviewModeCard
          mode="deterministic"
          title="Deterministic Review"
          description="Document standards & style"
          icon="deterministicReview"
          status={cards.deterministic.status}
          statusText={cards.deterministic.statusText}
          profileLabel={cards.deterministic.profileLabel}
          metadata={cards.deterministic.metadata}
          primaryAction={
            <Button
              as="button"
              appearance="primary"
              disabled={cards.deterministic.primaryAction.disabled}
              onClick={() => onNavigate("review")}
            >
              {cards.deterministic.primaryAction.label}
            </Button>
          }
        />
        <ReviewModeCard
          mode="semantic"
          title="Semantic Review"
          description="Review selected writing"
          icon="semanticReview"
          status={cards.semantic.status}
          statusText={cards.semantic.statusText}
          profileLabel={cards.semantic.profileLabel}
          metadata={cards.semantic.metadata}
          primaryAction={
            <Button
              as="button"
              appearance="primary"
              disabled={cards.semantic.primaryAction.disabled}
              onClick={() =>
                onNavigate(cards.semantic.primaryAction.destination ?? "semantic-review")
              }
            >
              {cards.semantic.primaryAction.label}
            </Button>
          }
        />
        <ReviewModeCard
          mode="consistency"
          title="Consistency Review"
          description="Cross-report consistency"
          icon="consistencyReview"
          status={cards.consistency.status}
          statusText={cards.consistency.statusText}
          metadata={cards.consistency.metadata}
          primaryAction={
            <Button
              as="button"
              appearance="primary"
              disabled={cards.consistency.primaryAction.disabled}
              onClick={() => onNavigate("consistency")}
            >
              {cards.consistency.primaryAction.label}
            </Button>
          }
        />
      </div>

      {cards.attention !== null && (
        <div className={styles.attention} role="status">
          <Text size={300} className={styles.attentionText}>
            {cards.attention}
          </Text>
          <Button
            as="button"
            appearance="outline"
            size="small"
            onClick={() => onNavigate("review")}
          >
            Run review again
          </Button>
        </div>
      )}

      {!state.setup.complete && (
        <section className={styles.setupCard} aria-labelledby="home-setup-heading">
          <Text id="home-setup-heading" size={400} weight="semibold" as="h2">
            Complete setup
          </Text>
          <div className={styles.setupItems}>
            {state.setup.items
              .filter((item) => !item.ready)
              .map((item) => {
                const { page, label } = setupControl(item.control);
                return (
                  <div className={styles.setupItem} key={item.id}>
                    <div className={styles.setupItemContent}>
                      <Text size={300} className={styles.setupItemLabel}>
                        {item.label}
                      </Text>
                      <Text size={200} className={styles.setupText}>
                        {item.blocked}
                      </Text>
                      <Text size={200} className={styles.setupText}>
                        {page}
                      </Text>
                    </div>
                    <Button
                      as="button"
                      appearance="outline"
                      size="small"
                      /*
                       * The row is not a group, so a reader who tabs straight to
                       * the button hears only "Save draft". Naming the page in
                       * the accessible name supplies the context the sighted user
                       * gets from the line above, and starts with the visible
                       * label so voice control still matches it.
                       */
                      aria-label={`${label}: ${page}`}
                      onClick={() => onNavigate(item.destination)}
                    >
                      {label}
                    </Button>
                  </div>
                );
              })}
          </div>
        </section>
      )}
    </div>
  );
}
