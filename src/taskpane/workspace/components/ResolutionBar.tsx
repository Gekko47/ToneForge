/**
 * Resolution options for one review item (v2 §3.2).
 *
 * Options render in the order the presenter supplies, primary first. A
 * disabled option states its reason as visible text referenced by the control,
 * so no control is a silent dead end (ADR-0069).
 */
import React, { useId } from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import type { ResolutionOption } from "../resolutions";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "flex-start",
    gap: tokens.spacingHorizontalS,
    marginTop: tokens.spacingVerticalS,
  },
  option: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXXS,
    maxWidth: "100%",
  },
  helper: {
    margin: 0,
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
    overflowWrap: "anywhere",
  },
  reason: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
    overflowWrap: "anywhere",
  },
});

export interface ResolutionBarProps {
  itemKey: string;
  resolutions: readonly ResolutionOption[];
  onSelect: (resolution: ResolutionOption) => void;
}

export default function ResolutionBar({
  itemKey,
  resolutions,
  onSelect,
}: ResolutionBarProps): React.ReactNode {
  const styles = useStyles();
  const baseId = useId().replace(/:/g, "");
  return (
    <div className={styles.root} role="group" aria-label="Resolutions">
      {resolutions.map((resolution, index) => {
        const helperId = `resolution-${itemKey}-${baseId}-${index}`;
        const helper =
          resolution.enabled || resolution.disabledReason === undefined
            ? resolution.description
            : resolution.disabledReason;
        const helperClass = resolution.enabled ? styles.helper : styles.reason;
        return (
          <div key={resolution.id} className={styles.option}>
            <Button
              appearance={index === 0 ? "primary" : "secondary"}
              disabled={!resolution.enabled}
              aria-describedby={helperId}
              onClick={() => onSelect(resolution)}
            >
              {resolution.label}
            </Button>
            <p id={helperId} className={helperClass}>
              {helper}
            </p>
          </div>
        );
      })}
    </div>
  );
}
