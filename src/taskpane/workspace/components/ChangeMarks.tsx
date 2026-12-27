/**
 * What changed between two wordings. *Changes* marks added and removed words,
 * each with a text alternative so colour and line are never the only signal.
 */
import React, { useMemo, useState } from "react";
import { Tab, TabList, makeStyles, tokens } from "@fluentui/react-components";
import { diffWords, type WordChange } from "../../../shared/utils/diffWords";
import { meaning } from "../../theme/tokens";
import { useSheetStyles } from "./sheetStyles";

const useStyles = makeStyles({
  added: {
    backgroundColor: meaning.differs,
    color: tokens.colorNeutralForeground1,
    fontWeight: tokens.fontWeightSemibold,
    textDecorationLine: "underline",
  },
  removed: {
    color: tokens.colorNeutralForeground2,
    textDecorationLine: "line-through",
  },
});

export interface ChangeMarksProps {
  original: string;
  revised: string;
  /** Shown as *Final* in place of the plain text, so the revision can be edited there. */
  editor?: React.ReactNode;
}

export default function ChangeMarks({
  original,
  revised,
  editor,
}: ChangeMarksProps): React.ReactNode {
  const styles = useStyles();
  const shared = useSheetStyles();
  const [view, setView] = useState<"changes" | "final">("changes");
  const changes = useMemo(() => diffWords(original, revised), [original, revised]);

  if (changes === null) {
    return (
      <div className={shared.tight}>
        <h3 className={shared.heading}>Original</h3>
        <p className={shared.text}>{original}</p>
        <h3 className={shared.heading}>Revised</h3>
        {editor ?? <p className={shared.text}>{revised}</p>}
      </div>
    );
  }

  const piece = (change: WordChange, index: number): React.ReactNode => {
    if (change.kind === "same") return <span key={index}>{`${change.text} `}</span>;
    const Tag = change.kind === "added" ? "ins" : "del";
    return (
      <React.Fragment key={index}>
        <Tag className={change.kind === "added" ? styles.added : styles.removed}>
          <span className="sr-only">{change.kind === "added" ? "added: " : "removed: "}</span>
          {change.text}
        </Tag>{" "}
      </React.Fragment>
    );
  };

  return (
    <div className={shared.tight}>
      <TabList
        size="small"
        selectedValue={view}
        onTabSelect={(_event, data) => setView(data.value === "final" ? "final" : "changes")}
        aria-label="How to show the revision"
      >
        <Tab value="changes">Changes</Tab>
        <Tab value="final">Final</Tab>
      </TabList>
      {view === "final" && editor !== undefined ? (
        editor
      ) : (
        <p className={shared.text} data-view={view}>
          {view === "final" ? revised : changes.map(piece)}
        </p>
      )}
    </div>
  );
}
