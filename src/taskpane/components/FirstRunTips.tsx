/** One line of help on Full review until the user dismisses it. */
import React from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { loadState, saveState } from "../../core/state/persistence";
import { usePersistedState } from "../state/usePersistedState";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
    marginBottom: tokens.spacingVerticalS,
  },
  text: { margin: 0, flex: "1 1 180px", minWidth: 0, overflowWrap: "anywhere" },
});

export const FIRST_RUN_TIP =
  "Style is checked on this computer. Tone and Substance ask before sending any text.";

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
      <p id="first-run-tip" className={styles.text}>
        {FIRST_RUN_TIP}
      </p>
      <Button size="small" aria-describedby="first-run-tip" onClick={dismiss}>
        Got it
      </Button>
    </section>
  );
}
