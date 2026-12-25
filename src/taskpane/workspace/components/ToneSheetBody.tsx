/** What differs, then this passage and the one it is compared with (§5.3). */
import React from "react";
import PassageBlock from "./PassageBlock";
import { goToFor, type SheetBodyProps } from "./SheetBodies.shared";
import { useSheetStyles } from "./sheetStyles";

const LEADS = { this: "This passage", compared: "Compared with", other: "Also" } as const;

export default function ToneSheetBody({ item, onSelect }: SheetBodyProps): React.ReactNode {
  const shared = useSheetStyles();
  return (
    <div className={shared.stack}>
      <p className={shared.text}>{item.summary}</p>
      {item.passages.map((passage, index) => (
        <PassageBlock
          key={`${passage.role}-${index}`}
          passage={passage}
          lead={LEADS[passage.role]}
          goTo={goToFor(item, index)}
          onGoTo={onSelect}
        />
      ))}
    </div>
  );
}
