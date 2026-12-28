/** What each section is for, which decides the tone expected there. The author can correct it. */
import React from "react";
import { Dropdown, Field, Option, makeStyles } from "@fluentui/react-components";
import { PURPOSE_NAMES } from "../purposeNames";
import { useSheetStyles } from "./sheetStyles";

const useStyles = makeStyles({ choice: { minWidth: "0" } });

type Purpose = keyof typeof PURPOSE_NAMES;
const PURPOSES = Object.keys(PURPOSE_NAMES) as Purpose[];
/** Not something an author would say a section is for. */
const OFFERED = PURPOSES.filter((purpose) => purpose !== "unknown" && purpose !== "mixed");

export interface SectionPurposesProps {
  sections: readonly { key: string; heading: string; purpose: Purpose }[];
  onCorrect: (key: string, purpose: Purpose) => void;
}

export default function SectionPurposes({
  sections,
  onCorrect,
}: SectionPurposesProps): React.ReactNode {
  const styles = useStyles();
  const shared = useSheetStyles();
  return (
    <div className={shared.stack}>
      <p className={shared.note}>
        Tone expects something different of each. Correct any that is wrong.
      </p>
      {sections.map(({ key, heading, purpose }) => (
        <Field key={key} label={heading}>
          <Dropdown
            className={styles.choice}
            value={PURPOSE_NAMES[purpose]}
            selectedOptions={[purpose]}
            onOptionSelect={(_event, { optionValue }) => {
              const chosen = OFFERED.find((entry) => entry === optionValue);
              if (chosen !== undefined) onCorrect(key, chosen);
            }}
          >
            {OFFERED.map((entry) => (
              <Option key={entry} value={entry}>
                {PURPOSE_NAMES[entry]}
              </Option>
            ))}
          </Dropdown>
        </Field>
      ))}
    </div>
  );
}
