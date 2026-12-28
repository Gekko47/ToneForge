/** The ways to start a profile, or to give one the style it does not have yet. */
import React from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { createLearnedBase } from "../../analysis/deterministic/learnConventions";
import {
  createExpertReportProfile,
  EXPERT_REPORT_NAME,
} from "../../core/domain/expertReportProfile";
import { createEmptyProfile, type StyleProfile } from "../../core/domain/StyleProfile";
import type { CapturedSample } from "../../style/sampleCapture";
import { Notice } from "../components/common/Notice";
import { useSheetStyles } from "../workspace/components/sheetStyles";
import { LearnStyle } from "./LearnStyle";
import { sampleFromDocument } from "./sample";

const useStyles = makeStyles({
  choices: {
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: tokens.spacingVerticalS,
  },
  choice: { justifyContent: "flex-start", flexWrap: "wrap", minHeight: "40px" },
});

export interface NewProfileProps {
  /** Receives the name to give it, and its settings. */
  onStart: (name: string, profile: StyleProfile) => void;
}

export function NewProfile({ onStart }: NewProfileProps): React.ReactNode {
  const styles = useStyles();
  const shared = useSheetStyles();
  const [sample, setSample] = React.useState<CapturedSample | "ask" | null>(null);
  const [refusal, setRefusal] = React.useState<string | null>(null);
  const [reading, setReading] = React.useState(false);

  async function fromDocument(): Promise<void> {
    setReading(true);
    const result = await sampleFromDocument(false);
    setReading(false);
    if (result.ok) setSample(result.sample);
    else setRefusal(result.reason);
  }

  if (sample !== null) {
    return (
      <LearnStyle
        initial={sample === "ask" ? null : sample}
        action={(kept) => `Use these ${kept}`}
        onKeep={(apply) => onStart("My style", apply(createLearnedBase("My style")))}
      />
    );
  }

  return (
    <div className={shared.stack}>
      <div className={styles.choices}>
        <Button
          className={styles.choice}
          disabled={reading}
          onClick={() => {
            setRefusal(null);
            void fromDocument();
          }}
        >
          {reading ? "Reading this document…" : "Learn from this document"}
        </Button>
        <Button className={styles.choice} onClick={() => setSample("ask")}>
          Learn from a sample
        </Button>
        <Button
          className={styles.choice}
          onClick={() => onStart(EXPERT_REPORT_NAME, createExpertReportProfile())}
        >
          {EXPERT_REPORT_NAME}
        </Button>
        <Button
          className={styles.choice}
          onClick={() => onStart("My style", createEmptyProfile("My style"))}
        >
          Standard settings
        </Button>
      </div>
      {refusal === null ? null : (
        <Notice intent="error" role="alert">
          {refusal}
        </Notice>
      )}
    </div>
  );
}
