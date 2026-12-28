/** What the author can set for the Tone checks that need no AI. */
import React from "react";
import { Checkbox, Label } from "@fluentui/react-components";
import {
  DEFAULT_FACTUAL_SECTIONS,
  FACTUAL_SECTION_CHOICES,
  type ExpertToneSettings,
  type FactualSection,
} from "../../../core/domain/ExpertToneSettings";
import { LinesField } from "./LinesField";

const SECTION_NAMES: Record<FactualSection, string> = {
  chronology: "Chronology",
  background: "Background",
  instructions: "Instructions",
  evidence_considered: "Documents and evidence",
  introduction: "Introduction",
  methodology: "Method",
};

export default function ExpertToneFields({
  settings,
  onChange,
}: {
  settings: ExpertToneSettings;
  onChange: (next: ExpertToneSettings) => void;
}): React.ReactNode {
  const chosen = settings.factualSections ?? DEFAULT_FACTUAL_SECTIONS;
  return (
    <>
      <LinesField
        id="sem-tone-allow"
        label="Words to allow (one per line)"
        rows={3}
        value={settings.toneAllow ?? []}
        limit={100}
        onChange={(toneAllow) => onChange({ toneAllow })}
      />
      <div role="group" aria-labelledby="sem-factual-sections">
        <Label id="sem-factual-sections">Sections that should hold no opinion</Label>
        <div>
          {FACTUAL_SECTION_CHOICES.map((section) => (
            <Checkbox
              key={section}
              label={SECTION_NAMES[section]}
              checked={chosen.includes(section)}
              onChange={(_event, { checked }) =>
                onChange({
                  factualSections: FACTUAL_SECTION_CHOICES.filter((choice) =>
                    choice === section ? checked === true : chosen.includes(choice),
                  ),
                })
              }
            />
          ))}
        </div>
      </div>
      <Checkbox
        label="My instructions ask for legal conclusions"
        checked={settings.legalConclusionsExpected === true}
        onChange={(_event, { checked }) => onChange({ legalConclusionsExpected: checked === true })}
      />
    </>
  );
}
