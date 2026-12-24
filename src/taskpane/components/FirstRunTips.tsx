/** Three short tips on Home until the user dismisses them (Batch 62). */
import React from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { loadState, saveState } from "../../core/state/persistence";
import { usePersistedState } from "../state/usePersistedState";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: tokens.spacingVerticalXS,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    backgroundColor: tokens.colorNeutralBackground2,
    borderRadius: tokens.borderRadiusMedium,
  },
  list: { margin: 0, paddingLeft: tokens.spacingHorizontalL, overflowWrap: "anywhere" },
});

export const FIRST_RUN_TIPS = [
  "Press Review document. Style is checked on this computer.",
  "Tone and Substance send text only after you allow each one and press Send.",
  "Fix, keep or dismiss each item, then re-check what you changed.",
] as const;

function dismiss(): void {
  const state = loadState();
  saveState({ ...state, settings: { ...state.settings, firstRunTipsDismissed: true } });
}

export default function FirstRunTips(): React.ReactNode {
  const styles = useStyles();
  const { settings } = usePersistedState();
  if (settings.firstRunTipsDismissed === true) return null;
  return (
    <section className={styles.root} aria-label="Getting started">
      <ol className={styles.list}>
        {FIRST_RUN_TIPS.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ol>
      <Button size="small" onClick={dismiss}>
        Got it
      </Button>
    </section>
  );
}
