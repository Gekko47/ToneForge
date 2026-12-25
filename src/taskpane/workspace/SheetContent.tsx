/** The open finding: header, lens body, about, and the decision or wording view. */
import React, { useState } from "react";
import { Button } from "@fluentui/react-components";
import AboutFinding from "./components/AboutFinding";
import DecisionFooter, { type FooterState } from "./components/DecisionFooter";
import ReviewSheet from "./components/ReviewSheet";
import StyleSheetBody from "./components/StyleSheetBody";
import SubstanceSheetBody from "./components/SubstanceSheetBody";
import ToneSheetBody from "./components/ToneSheetBody";
import { useSheetStyles } from "./components/sheetStyles";
import type { ResolutionOption } from "./resolutions";
import type { ReviewItem } from "./reviewItem";
import type { ItemStatus } from "./statuses";
import type { SheetNavigation } from "./useSheetNavigation";

/** Decisions that hand the passage to the author to edit in Word. */
const EDITS_IN_WORD: ReadonlySet<string> = new Set(["tone-fix-myself", "substance-fix-myself"]);

export interface SheetContentProps {
  item: ReviewItem;
  status: ItemStatus;
  note: string | undefined;
  navigation: SheetNavigation;
  onSelect: (resolution: ResolutionOption) => void;
  /** The wording view, while it is open. */
  panel: React.ReactNode;
  changed: boolean;
  /** `true` after the author's own edit, so a Tone finding is looked at again. */
  onRecheck: (edited?: boolean) => void;
  trackedOff: FooterState["trackedOff"];
  /** The form chosen in the body. */
  choice: string | undefined;
  onChoose: (resolutionId: string) => void;
  typedNote: string;
  onTypedNote: (note: string) => void;
}

export default function SheetContent({
  item,
  status,
  note,
  navigation,
  onSelect,
  panel,
  changed,
  onRecheck,
  trackedOff,
  choice,
  onChoose,
  typedNote,
  onTypedNote,
}: SheetContentProps): React.ReactNode {
  const styles = useSheetStyles();
  const { position, count, previous, next } = navigation.neighbours;
  const selected = item.resolutions.find((entry) => entry.id === choice);
  const [editing, setEditing] = useState<string | null>(null);

  function decide(resolution: ResolutionOption): void {
    onSelect(resolution);
    if (EDITS_IN_WORD.has(resolution.id)) setEditing(item.key);
  }

  function blocked(): React.ReactNode | undefined {
    if (status === "fixed") return <p className={styles.note}>{note ?? "Fixed."}</p>;
    if (status === "acknowledged" || status === "notAnIssue") {
      return (
        <div className={styles.row}>
          <Button onClick={() => navigation.undo(item.key)}>Reopen</Button>
        </div>
      );
    }
    const mine = editing === item.key;
    if (!changed && !mine) return undefined;
    return (
      <div className={styles.row}>
        <p className={styles.text}>
          {changed ? "This text has changed." : "Edit the passage in Word, then re-check."}
        </p>
        <Button appearance="primary" onClick={() => onRecheck(mine)}>
          Re-check
        </Button>
        {mine ? (
          <Button appearance="subtle" onClick={() => setEditing(null)}>
            Back
          </Button>
        ) : null}
      </div>
    );
  }

  const body = { item, onSelect };
  return (
    <ReviewSheet
      item={item}
      position={position}
      count={count}
      onBack={navigation.back}
      {...(previous === undefined ? {} : { onPrevious: () => navigation.open(previous) })}
      {...(next === undefined ? {} : { onNext: () => navigation.open(next) })}
    >
      {panel ?? (
        <>
          {item.engine === "style" ? (
            <StyleSheetBody {...body} selected={selected} onChoose={onChoose} />
          ) : item.engine === "substance" ? (
            <SubstanceSheetBody {...body} typedNote={typedNote} onTypedNote={onTypedNote} />
          ) : (
            <ToneSheetBody {...body} />
          )}
          <AboutFinding
            item={item}
            note={note}
            onSelect={onSelect}
            onOpenRelated={navigation.open}
          />
          <DecisionFooter
            resolutions={item.resolutions}
            onSelect={decide}
            selected={selected}
            notice={item.notice}
            blocked={blocked()}
            outcome={navigation.outcome}
            onUndo={navigation.undo}
            trackedOff={trackedOff}
          />
        </>
      )}
    </ReviewSheet>
  );
}
