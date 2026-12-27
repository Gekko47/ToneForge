/** Learn a style from a sample, on this computer. Nothing is sent and nothing is saved until kept. */
import React from "react";
import {
  applyLearned,
  learnConventions,
  type LearnedStyle,
} from "../../analysis/deterministic/learnConventions";
import type { StyleProfile } from "../../core/domain/StyleProfile";
import type { CapturedSample } from "../../style/sampleCapture";
import { useSheetStyles } from "../workspace/components/sheetStyles";
import { LearnedChoices } from "./LearnedChoices";
import { SampleChooser } from "./SampleChooser";

/** Adds the kept choices to a profile. */
export type ApplyLearned = (profile: StyleProfile) => StyleProfile;

export interface LearnStyleProps {
  /** A sample already read, such as the open document. */
  initial?: CapturedSample | null;
  action: (kept: number) => string;
  onKeep: (apply: ApplyLearned) => void;
}

export function LearnStyle({ initial = null, action, onKeep }: LearnStyleProps): React.ReactNode {
  const shared = useSheetStyles();
  const [learned, setLearned] = React.useState<LearnedStyle | null>(() =>
    initial === null ? null : learnConventions(initial.text),
  );
  if (learned === null) {
    return (
      <SampleChooser
        document="whole"
        onSample={(sample) => setLearned(learnConventions(sample.text))}
      />
    );
  }
  return (
    <LearnedChoices
      choices={learned.conventions.map(({ key, label, form, count, total }) => ({
        id: key,
        title: label,
        value: form,
        evidence: `${count} of ${total} places`,
      }))}
      action={action}
      onDiscard={() => setLearned(null)}
      onKeep={(ids) => {
        const kept = learned.conventions.filter(({ key }) => ids.has(key));
        onKeep((profile) => applyLearned(profile, kept));
      }}
    >
      {learned.mixed.length === 0 ? null : (
        <p
          className={shared.note}
        >{`Used both ways, so not changed: ${learned.mixed.join(", ")}.`}</p>
      )}
    </LearnedChoices>
  );
}
