/**
 * The sheet footer: one decision row, then one quiet row (findings UX §3.2).
 *
 * A result line or a question replaces the footer's content, never stacks
 * above it. A decision that writes is replaced by *Turn on tracked editing*
 * while that preference is off, so no path offers Apply and then refuses.
 */
import React from "react";
import { Button } from "@fluentui/react-components";
import { StickyActionBar } from "../../components/common";
import type { Outcome } from "../outcome";
import { placementOf, writesDocument, type ResolutionOption } from "../resolutions";
import TrackedOff from "./TrackedOff";
import { useSheetStyles } from "./sheetStyles";

export interface FooterState {
  /** The last decision's result, with Undo or View. */
  outcome?: Outcome | null | undefined;
  onUndo?: ((key: string) => void) | undefined;
  /** Set while tracked editing is off. */
  trackedOff?: { onTurnOn: () => void; problem?: string | null | undefined } | undefined;
}

export interface DecisionFooterProps extends FooterState {
  resolutions: readonly ResolutionOption[];
  onSelect: (resolution: ResolutionOption) => void;
  /** The form chosen in the body, whose change the filled button names. */
  selected?: ResolutionOption | undefined;
  /** One sentence above the decision: a question, or why there is none. */
  notice?: string | undefined;
  /** Replaces the decision, e.g. "This text has changed". */
  blocked?: React.ReactNode | undefined;
}

export function OutcomeLine({
  outcome,
  onUndo,
}: {
  outcome: Outcome;
  onUndo?: ((key: string) => void) | undefined;
}): React.ReactNode {
  const styles = useSheetStyles();
  return (
    <div className={styles.row} data-outcome={outcome.key}>
      {outcome.refused === true ? (
        <p role="alert" className={styles.note}>
          {outcome.text}
        </p>
      ) : (
        <p className={styles.note}>{outcome.text}</p>
      )}
      {outcome.undo === true && onUndo !== undefined ? (
        <Button
          appearance="transparent"
          className={styles.quiet}
          onClick={() => onUndo(outcome.key)}
        >
          Undo
        </Button>
      ) : null}
      {outcome.takeBack !== undefined ? (
        <Button appearance="transparent" className={styles.quiet} onClick={outcome.takeBack}>
          Take back
        </Button>
      ) : null}
      {outcome.view !== undefined ? (
        <Button appearance="transparent" className={styles.quiet} onClick={outcome.view}>
          View
        </Button>
      ) : null}
    </div>
  );
}

export default function DecisionFooter({
  resolutions,
  onSelect,
  selected,
  notice,
  blocked,
  outcome,
  onUndo,
  trackedOff,
}: DecisionFooterProps): React.ReactNode {
  const styles = useSheetStyles();
  const baseId = React.useId();
  const decisions = resolutions.filter((entry) => placementOf(entry) === "decision");
  const choosing = decisions.some((entry) => entry.choice === true);
  const filled = choosing ? (selected === undefined ? [] : [selected]) : decisions;
  const quiet = resolutions.filter((entry) => placementOf(entry) === "quiet");
  const writes = choosing || filled.some(writesDocument);
  const off = trackedOff !== undefined && writes;
  const shown = off ? filled.filter((entry) => !writesDocument(entry)) : filled;
  // Neither of two statements is recommended, so neither is filled.
  const peers = shown.length > 1 && shown.every((entry) => entry.kind === "decide");
  const reasons = [
    ...new Set(
      [...shown, ...quiet].flatMap((entry) =>
        entry.enabled || entry.disabledReason === undefined ? [] : [entry.disabledReason],
      ),
    ),
  ];
  const reasonId = (entry: ResolutionOption): string | undefined =>
    entry.enabled || entry.disabledReason === undefined
      ? undefined
      : `${baseId}-reason-${reasons.indexOf(entry.disabledReason)}`;

  /*
   * A short button keeps its long label: as the name when the long one begins
   * with it (so speech input still matches), otherwise as the description.
   */
  const button = (
    entry: ResolutionOption,
    appearance: "primary" | "secondary" | "subtle",
    className: string,
  ): React.ReactNode => {
    const short = entry.shortLabel;
    const named = short !== undefined && entry.label.startsWith(short);
    const describedBy =
      reasonId(entry) ??
      (short !== undefined && !named ? `${baseId}-about-${entry.id}` : undefined);
    return (
      <React.Fragment key={entry.id}>
        <Button
          appearance={appearance}
          className={className}
          disabled={!entry.enabled}
          {...(named ? { "aria-label": entry.label } : {})}
          {...(describedBy === undefined ? {} : { "aria-describedby": describedBy })}
          onClick={() => onSelect(entry)}
        >
          {short ?? entry.label}
        </Button>
        {short !== undefined && !named ? (
          <span id={`${baseId}-about-${entry.id}`} className="sr-only">
            {entry.label}
          </span>
        ) : null}
      </React.Fragment>
    );
  };

  return (
    <StickyActionBar>
      <div className={styles.footer}>
        {outcome !== null && outcome !== undefined ? (
          <OutcomeLine outcome={outcome} onUndo={onUndo} />
        ) : null}
        {blocked !== undefined ? (
          blocked
        ) : (
          <>
            {notice !== undefined ? <p className={styles.text}>{notice}</p> : null}
            {off ? <TrackedOff {...trackedOff} /> : null}
            {shown.length > 0 ? (
              <div className={styles.row}>
                {shown.map((entry, index) =>
                  button(
                    entry,
                    index === 0 && !off && !peers ? "primary" : "secondary",
                    styles.natural,
                  ),
                )}
              </div>
            ) : null}
            {quiet.length > 0 ? (
              <div className={styles.row}>
                {quiet.map((entry) => button(entry, "subtle", styles.quiet))}
              </div>
            ) : null}
            {reasons.map((reason, index) => (
              <p key={reason} id={`${baseId}-reason-${index}`} className={styles.note}>
                {reason}
              </p>
            ))}
          </>
        )}
      </div>
    </StickyActionBar>
  );
}
