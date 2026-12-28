/** The one warning about the whole list: the first that applies. */
import React from "react";
import { Button, makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import { meaning } from "../../theme/tokens";
import { useSheetStyles } from "./sheetStyles";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    borderLeft: `3px solid ${meaning.differsBar}`,
  },
  info: { borderLeftColor: tokens.colorNeutralStroke1 },
});

export interface ListWarning {
  text: string;
  action?: string;
  onAction?: () => void;
  /** A fact about the list rather than a problem with it. */
  info?: boolean;
}

export interface ListWarningInput {
  trackedOn: boolean;
  trackedProblem: string | null;
  turnOnTracked: () => void;
  staleCount: number;
  /** Tone or Substance read an earlier wording of the document. */
  aiStale: boolean;
  recheck: () => void;
  limited: string | null;
  showChecked: () => void;
  hasProfile: boolean;
}

/** Everything that could be said about the list, most pressing first. */
export function listWarnings(input: ListWarningInput): readonly (ListWarning | false)[] {
  const { staleCount, limited, recheck } = input;
  return [
    !input.trackedOn && {
      text:
        input.trackedProblem ??
        "Changes are made as tracked changes, and changes are switched off.",
      action: "Turn on",
      onAction: input.turnOnTracked,
    },
    staleCount > 0 && {
      text: `${staleCount} item${staleCount === 1 ? "" : "s"} may have changed`,
      action: "Re-check",
      onAction: recheck,
    },
    input.aiStale && {
      text: "The document has changed since the AI read it.",
      action: "Re-check",
      onAction: recheck,
    },
    limited !== null && { text: limited, action: "Details", onAction: input.showChecked },
    !input.hasProfile && {
      text: "Showing checks within this document only.",
      // The header's profile slot already offers "Add a profile".
      info: true,
    },
  ];
}

export default function ListStrip({
  warnings,
}: {
  /** In priority order; only the first is shown. */
  warnings: readonly (ListWarning | false | null | undefined)[];
}): React.ReactNode {
  const styles = useStyles();
  const shared = useSheetStyles();
  const first = warnings.find((entry): entry is ListWarning => Boolean(entry));
  if (first === undefined) return null;
  return (
    <div className={mergeClasses(styles.root, first.info && styles.info)}>
      <p className={shared.note}>{first.text}</p>
      {first.action === undefined ? null : (
        <Button appearance="transparent" className={shared.quiet} onClick={first.onAction}>
          {first.action}
        </Button>
      )}
    </div>
  );
}
