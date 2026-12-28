/** The one switch that lets footnotes be read (EN-6). It never lets one be changed or sent. */
import React from "react";
import { Checkbox } from "@fluentui/react-components";
import { NOTE_SWITCH } from "../workspace/coverageNotes";

export function NoteCheckSwitch(props: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}): React.ReactNode {
  return (
    <div>
      <Checkbox
        label={NOTE_SWITCH}
        aria-describedby="policy-note-check-detail"
        checked={props.checked}
        onChange={(_event, data) => props.onChange(data.checked === true)}
      />
      <p id="policy-note-check-detail" className="tf-sub">
        Notes are read, never changed.
      </p>
    </div>
  );
}
