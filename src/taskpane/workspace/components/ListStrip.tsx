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
