/** The one warning about the whole list: the first that applies. */
import React from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { useSheetStyles } from "./sheetStyles";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorStatusWarningBackground1,
  },
});

export interface ListWarning {
  text: string;
  action: string;
  onAction: () => void;
}

export interface ListWarningInput {
  trackedOn: boolean;
  trackedProblem: string | null;
  turnOnTracked: () => void;
  staleCount: number;
  toneStale: boolean;
  recheck: () => void;
  limited: string | null;
  showChecked: () => void;
  hasProfile: boolean;
  onOpenProfile: () => void;
}

/** Everything that could be said about the list, most pressing first. */
export function listWarnings(input: ListWarningInput): readonly (ListWarning | false)[] {
  const { staleCount, limited, recheck } = input;
  return [
    !input.trackedOn && {
      text:
        input.trackedProblem ?? "Changes are made as tracked changes, and tracked editing is off.",
      action: "Turn on",
      onAction: input.turnOnTracked,
    },
    staleCount > 0 && {
      text: `${staleCount} item${staleCount === 1 ? "" : "s"} may have changed`,
      action: "Re-check",
      onAction: recheck,
    },
    input.toneStale && {
      text: "The document has changed since the tone review.",
      action: "Re-check",
      onAction: recheck,
    },
    limited !== null && { text: limited, action: "Details", onAction: input.showChecked },
    !input.hasProfile && {
      text: "Showing consistency checks only.",
      action: "Create a style profile",
      onAction: input.onOpenProfile,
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
    <div className={styles.root}>
      <p className={shared.note}>{first.text}</p>
      <Button appearance="transparent" className={shared.quiet} onClick={first.onAction}>
        {first.action}
      </Button>
    </div>
  );
}
