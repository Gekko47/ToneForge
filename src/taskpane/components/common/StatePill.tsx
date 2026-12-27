import React from "react";
import { Button, Tooltip, makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import { meaning } from "../../theme/tokens";
import type { TaskPaneDestination } from "../../routes";
import { ToneBadge, type StatusTone } from "./StatusBadge";

const useStyles = makeStyles({
  /*
   * Both roots are flex children in a header row. Without `min-width: 0` they
   * refuse to shrink and push the row wider than the pane, which is the spill
   * defect these components are meant to remove rather than reproduce.
   */
  shrinkable: {
    maxWidth: "100%",
    minWidth: 0,
  },
  value: {
    display: "block",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  rail: {
    display: "grid",
    gap: tokens.spacingHorizontalXS,
    gridTemplateColumns: "repeat(auto-fit, minmax(0, 1fr))",
    listStyleType: "none",
    margin: 0,
    padding: 0,
  },
  stage: {
    minWidth: 0,
  },
  marker: {
    display: "block",
    height: "3px",
    borderRadius: "2px",
    backgroundColor: tokens.colorNeutralStroke2,
  },
  markerDone: {
    backgroundColor: tokens.colorBrandBackground,
  },
  markerCurrent: {
    backgroundColor: meaning.act,
  },
  markerBlocked: {
    backgroundColor: meaning.fixFirst,
  },
  stageButton: {
    width: "100%",
    /*
     * The label aligns under its own marker, so it starts rather than centres.
     * `flexWrap` is declared because the pane's responsive guard requires it of
     * every style block that positions its content along the main axis — a rule
     * that applies to `flex-start` as much as to `space-between`, since either
     * one can push a wide child past the edge if it cannot wrap.
     */
    justifyContent: "flex-start",
    flexWrap: "wrap",
    paddingLeft: 0,
    paddingRight: 0,
  },
  stageLabel: {
    display: "block",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
  },
  stageLabelCurrent: {
    color: tokens.colorNeutralForeground1,
    fontWeight: tokens.fontWeightSemibold,
  },
});

export interface StatePillProps {
  /** The condensed value, at most three words. */
  value: string;
  tone: StatusTone;
  /** What the value means. Part of the accessible name, never tooltip-only. */
  meaning: string;
  /** What follows from it, and what to do about it. Carried as the description. */
  impact: string;
  /** Where activating the pill goes. Omit, with `onNavigate`, for a read-only state. */
  destination?: TaskPaneDestination | undefined;
  /** Called with `destination` when the pill is activated. */
  onNavigate?: ((destination: TaskPaneDestination) => void) | undefined;
  className?: string | undefined;
}

/**
 * One condensed state value, and the way to act on it.
 *
 * **A pill is actionable only when it has somewhere to go.** With a destination it
 * is a `Button` shaped as a pill; without one it is a `ToneBadge`. That asymmetry
 * is deliberate: a pill that looks pressable and does nothing is worse than plain
 * text, and the pane already had states that looked like controls and were not.
 *
 * **The tooltip is never the only carrier.** For an actionable pill the
 * accessible name is `value: meaning`, so a screen-reader user hears what the
 * value is without hovering, and `impact` rides along as the description. For a
 * read-only pill the focusable wrapper has `role="note"` and `aria-label`
 * `value: meaning` (a generic span cannot be named under ARIA 1.2), while
 * `meaning` and `impact` are real (visually hidden) DOM text referenced by
 * `aria-describedby`; the wrapper is focusable so keyboard users can reach the
 * same detail the hover tooltip shows. `title` is not used: it is invisible
 * until hovered, absent on touch, and unreachable when a control is disabled —
 * the rule this refactor holds everywhere else.
 *
 * The Button carries the pill shape through Fluent's own `shape="circular"`
 * rather than nesting a `Badge` inside a button, which would put a `div` where
 * only phrasing content is allowed.
 */
export function StatePill({
  value,
  tone,
  meaning,
  impact,
  destination,
  onNavigate,
  className,
}: StatePillProps): React.ReactNode {
  const styles = useStyles();
  const label = `${value}: ${meaning}`;
  const descriptionId = React.useId();

  if (destination === undefined || onNavigate === undefined) {
    return (
      <span className={mergeClasses(styles.shrinkable, className)}>
        <Tooltip content={impact} relationship="description" withArrow>
          <span
            className={styles.shrinkable}
            role="note"
            tabIndex={0}
            aria-label={label}
            aria-describedby={descriptionId}
          >
            <ToneBadge tone={tone} label={value} />
          </span>
        </Tooltip>
        <span id={descriptionId} className="sr-only">
          {`${meaning} ${impact}`}
        </span>
      </span>
    );
  }

  return (
    <Tooltip content={impact} relationship="description" withArrow>
      <Button
        className={mergeClasses(styles.shrinkable, className)}
        appearance="outline"
        shape="circular"
        size="small"
        aria-label={label}
        onClick={() => onNavigate(destination)}
      >
        <span className={styles.value}>{value}</span>
      </Button>
    </Tooltip>
  );
}

/** One stage of a flow, and where it stands. */
export interface Stage {
  id: string;
  label: string;
  state: "done" | "current" | "upcoming" | "blocked";
}

export interface StepFlowProps {
  /**
   * The stages, in order.
   *
   * Exactly one may be `current`; a flow with none or several is a modelling
   * error the caller owns, and this component renders whatever it is given
   * rather than guessing.
   */
  stages: readonly Stage[];
  /** Called when a stage is chosen. Omit to render the rail as read-only progress. */
  onSelect?: ((id: string) => void) | undefined;
  children: React.ReactNode;
  className?: string | undefined;
}

/**
 * The stage frame both profile pages use.
 *
 * A stepper that breaks across two lines is still legible only if each cell owns
 * its own indicator — which is why every stage carries a 3 px marker above its
 * label instead of one bar spanning the row. At 260 px the grid reflows to two
 * cells per line and each one still reads as "this stage, this state", rather
 * than as a bar that now points at the wrong label.
 *
 * The current stage is `aria-current="step"`, and the rail carries a
 * `Step {n} of {m}` sentence for a reader who cannot see the markers.
 */
export function StepFlow({
  stages,
  onSelect,
  children,
  className,
}: StepFlowProps): React.ReactNode {
  const styles = useStyles();
  const currentIndex = stages.findIndex((stage) => stage.state === "current");
  const current = currentIndex === -1 ? null : (stages[currentIndex] ?? null);

  return (
    <div className={mergeClasses(styles.shrinkable, className)}>
      <nav aria-label="Stages">
        <ol className={styles.rail}>
          {stages.map((stage) => {
            const isCurrent = stage.state === "current";
            const marker =
              stage.state === "current"
                ? styles.markerCurrent
                : stage.state === "done"
                  ? styles.markerDone
                  : stage.state === "blocked"
                    ? styles.markerBlocked
                    : undefined;
            const labelClasses = mergeClasses(
              styles.stageLabel,
              isCurrent ? styles.stageLabelCurrent : undefined,
            );
            return (
              <li key={stage.id} className={styles.stage}>
                <span
                  className={mergeClasses(styles.marker, marker)}
                  aria-hidden="true"
                  data-stage-state={stage.state}
                />
                {onSelect === undefined ? (
                  <span className={labelClasses} aria-current={isCurrent ? "step" : undefined}>
                    {stage.label}
                  </span>
                ) : (
                  <Button
                    className={styles.stageButton}
                    appearance="transparent"
                    size="small"
                    aria-current={isCurrent ? "step" : undefined}
                    onClick={() => onSelect(stage.id)}
                  >
                    <span className={labelClasses}>{stage.label}</span>
                  </Button>
                )}
              </li>
            );
          })}
        </ol>
        {current === null ? null : (
          <span className="sr-only">
            {`Step ${currentIndex + 1} of ${stages.length}: ${current.label}`}
          </span>
        )}
      </nav>
      <div>{children}</div>
    </div>
  );
}
