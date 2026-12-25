/** Both statements, then what choosing one would change (§5.6). */
import React from "react";
import { Field, Input } from "@fluentui/react-components";
import PassageBlock from "./PassageBlock";
import { goToFor, type SheetBodyProps } from "./SheetBodies.shared";
import { useSheetStyles } from "./sheetStyles";

export interface SubstanceSheetBodyProps extends SheetBodyProps {
  /** Kept with *Acknowledge and skip*. */
  typedNote: string;
  onTypedNote: (note: string) => void;
}

export default function SubstanceSheetBody({
  item,
  onSelect,
  typedNote,
  onTypedNote,
}: SubstanceSheetBodyProps): React.ReactNode {
  const shared = useSheetStyles();
  const change = item.resolutions.find((entry) => (entry.changes?.length ?? 0) > 0);
  const preview = change?.changes?.[0];
  const target = preview === undefined ? undefined : item.passages[preview.passage];
  const canSkip = item.resolutions.some((entry) => entry.kind === "acknowledge");
  const alsoStated = item.comparison?.alsoStated;
  return (
    <div className={shared.stack}>
      <p className={shared.text}>{item.summary}</p>
      {preview === undefined || target === undefined ? (
        item.passages.map((passage, index) => (
          <PassageBlock
            key={index}
            passage={passage}
            lead={index === 0 ? "A" : "B"}
            goTo={goToFor(item, index)}
            onGoTo={onSelect}
          />
        ))
      ) : (
        <div className={shared.tight}>
          <h3 className={shared.heading}>{`${target.label} now`}</h3>
          <p className={shared.text}>{preview.before}</p>
          <h3 className={shared.heading}>Would become</h3>
          <p className={shared.text}>{preview.after}</p>
          <p className={shared.note}>{change?.description}</p>
        </div>
      )}
      {alsoStated === undefined ? null : <p className={shared.note}>{alsoStated}</p>}
      {canSkip ? (
        <Field label="Note if you skip (optional)">
          <Input value={typedNote} onChange={(_event, data) => onTypedNote(data.value)} />
        </Field>
      ) : null}
    </div>
  );
}
