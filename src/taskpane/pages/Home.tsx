import React from "react";
import { Button, Text, makeStyles, tokens } from "@fluentui/react-components";
import FirstRunTips from "../components/FirstRunTips";
import { ToneBadge } from "../components/common/StatusBadge";
import type { TaskPaneDestination } from "../routes";
import { setupBlockers } from "../setupStatus";
import { computeHomeCards, workspaceCard, type HomeCardState, type HomeState } from "./homeState";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalL,
  },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: tokens.spacingHorizontalM,
  },
  lensList: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalM,
  },
  lens: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: tokens.spacingHorizontalM,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    backgroundColor: tokens.colorNeutralBackground1,
    borderRadius: tokens.borderRadiusMedium,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  lensText: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXXS,
    minWidth: 0,
    flexGrow: 1,
  },
  lensTitle: {
    margin: 0,
  },
  description: {
    color: tokens.colorNeutralForeground2,
    overflowWrap: "anywhere",
  },
  statusRow: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
    minWidth: 0,
  },
  metadata: {
    color: tokens.colorNeutralForeground3,
    overflowWrap: "anywhere",
    minWidth: 0,
  },
  profile: {
    color: tokens.colorNeutralForeground3,
    overflowWrap: "anywhere",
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
    border: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  setupItems: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalS,
  },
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
    fontWeight: tokens.fontWeightSemibold,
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

interface LensLine {
  key: "style" | "tone" | "substance";
  title: string;
  description: string;
  card: HomeCardState;
  fallback: TaskPaneDestination;
}

export interface HomeProps {
  /** The raw pane state, computed by the caller. */
  state: HomeState;
  onNavigate: (destination: TaskPaneDestination) => void;
}

/**
 * The Home command centre: one start, three lens lines and the chosen action's blockers.
 *
 * One primary **Review document** button targets the workspace route;
 * **Review selection** is the secondary action. The three lens lines name
 * Style, Tone and Substance with their one-line descriptions and the next
 * action for each. The setup card lists only what blocks the action the page
 * leads with (Style's whole-document review), not every optional feature.
 * The state mapping lives in [`homeState.ts`](./homeState.ts).
 */
export default function Home({ state, onNavigate }: HomeProps): React.ReactNode {
  const styles = useStyles();
  const cards = computeHomeCards(state);
  const blockers = setupBlockers(state.setup, "scan");

  const lensLines: readonly LensLine[] = [
    {
      key: "style",
      title: "Style",
      description: "How it is written",
      card: workspaceCard(cards.deterministic, state.workspace, "style", "Style"),
      fallback: "review",
    },
    {
      key: "tone",
      title: "Tone",
      description: "How it sounds",
      card: workspaceCard(
        {
          status: "neutral",
          statusText: "No profile needed",
          profileLabel: cards.semantic.profileLabel,
          primaryAction: { label: "Review tone", disabled: false, destination: "tone" },
        },
        state.workspace,
        "tone",
        "Tone",
      ),
      fallback: "tone",
    },
    {
      key: "substance",
      title: "Substance",
      description: "What it says",
      card: workspaceCard(cards.consistency, state.workspace, "substance", "Substance"),
      fallback: "consistency",
    },
  ];

  return (
    <div className={styles.root} data-page="home">
      <div className={styles.actions}>
        <Button as="button" appearance="primary" onClick={() => onNavigate("workspace")}>
          Review document
        </Button>
        <Button as="button" appearance="secondary" onClick={() => onNavigate("semantic-review")}>
          Review selection
        </Button>
      </div>

      <FirstRunTips />

      <div className={styles.lensList}>
        {lensLines.map((line) => (
          <section key={line.key} className={styles.lens} aria-label={line.title}>
            <div className={styles.lensText}>
              <Text as="h2" size={400} weight="semibold" className={styles.lensTitle}>
                {line.title}
              </Text>
              <Text size={300} className={styles.description}>
                {line.description}
              </Text>
              <div className={styles.statusRow}>
                <ToneBadge
                  tone={line.card.status}
                  label={line.card.statusText}
                  title={line.card.statusText}
                />
                {line.card.metadata !== undefined && (
                  <Text size={200} className={styles.metadata}>
                    {line.card.metadata}
                  </Text>
                )}
              </div>
              {line.card.profileLabel !== undefined && (
                <Text size={200} className={styles.profile}>
                  {line.card.profileLabel}
                </Text>
              )}
            </div>
            <Button
              as="button"
              appearance="outline"
              disabled={line.card.primaryAction.disabled}
              onClick={() => onNavigate(line.card.primaryAction.destination ?? line.fallback)}
            >
              {line.card.primaryAction.label}
            </Button>
          </section>
        ))}
      </div>

      {cards.attention !== null && (
        <div className={styles.attention}>
          <Text size={300} className={styles.attentionText}>
            {cards.attention}
          </Text>
          <Button as="button" appearance="outline" onClick={() => onNavigate("review")}>
            Run review again
          </Button>
        </div>
      )}

      {blockers.length > 0 && (
        <section className={styles.setupCard} aria-labelledby="home-setup-heading">
          <Text id="home-setup-heading" size={400} weight="semibold" as="h2">
            Complete setup
          </Text>
          <div className={styles.setupItems}>
            {blockers.map((item) => {
              const { page, label } = setupControl(item.control);
              return (
                <div className={styles.setupItem} key={item.id}>
                  <div className={styles.setupItemContent}>
                    <Text size={300} className={styles.setupItemLabel}>
                      {item.label}
                    </Text>
                    <Text size={200} className={styles.setupText}>
                      {item.blocked ?? ""}
                    </Text>
                    <Text size={200} className={styles.setupText}>
                      {page}
                    </Text>
                  </div>
                  <Button
                    as="button"
                    appearance="outline"
                    /*
                     * Naming the page in the accessible name supplies the
                     * context the sighted user gets from the line above, and
                     * starts with the visible label so voice control matches.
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
