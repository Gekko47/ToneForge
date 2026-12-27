/** A profile's versions, newest first, each with the one thing that can be done with it. */
import React from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { SheetFrame } from "../workspace/components/ReviewSheet";
import { useSheetStyles } from "../workspace/components/sheetStyles";
import type { HistoryEntry } from "./history";

const SHOWN = 4;

const useStyles = makeStyles({
  entry: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: tokens.spacingVerticalXS,
    paddingBottom: tokens.spacingVerticalM,
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  head: {
    margin: 0,
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
    fontWeight: tokens.fontWeightSemibold,
  },
  changes: { margin: 0, paddingLeft: tokens.spacingHorizontalL },
});

/** A version of protection saved before dates were kept has only its number. */
export function versionName({ at, revision }: HistoryEntry): string {
  if (at === null) return `Version ${revision}`;
  return new Date(at).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Entry({
  entry,
  first,
  onGoBack,
}: {
  entry: HistoryEntry;
  first: boolean;
  onGoBack: () => void;
}): React.ReactNode {
  const styles = useStyles();
  const shared = useSheetStyles();
  const when = versionName(entry);
  const more = entry.changes.length - SHOWN;
  /* Versions saved in one minute share a time, so the name also says what each one changed. */
  const about = entry.changes[0]?.title ?? (first ? "first version" : "same settings");
  return (
    <li className={styles.entry}>
      <h3 className={styles.head}>{when}</h3>
      {entry.note === null ? null : <p className={shared.text}>{entry.note}</p>}
      {entry.changes.length > 0 ? (
        <ul className={styles.changes}>
          {entry.changes.slice(0, SHOWN).map(({ id, title, from, to }) => (
            <li key={id} className={shared.text}>
              {from === to ? `${title} changed` : `${title}: ${from} to ${to}`}
            </li>
          ))}
          {more > 0 ? <li className={shared.text}>{`and ${more} more`}</li> : null}
        </ul>
      ) : entry.note === null ? (
        <p className={shared.text}>{first ? "First version" : "Same settings"}</p>
      ) : null}
      {entry.inUse ? (
        <span className={shared.note}>In use</span>
      ) : (
        <>
          {entry.used ? null : <span className={shared.note}>Never used</span>}
          <Button aria-label={`Go back to this version, ${when}, ${about}`} onClick={onGoBack}>
            Go back to this version
          </Button>
        </>
      )}
    </li>
  );
}

export interface ProfileHistoryProps {
  entries: readonly HistoryEntry[];
  onBack: () => void;
  onGoBack: (revision: number, when: string) => void;
}

export function ProfileHistory({
  entries,
  onBack,
  onGoBack,
}: ProfileHistoryProps): React.ReactNode {
  const shared = useSheetStyles();
  return (
    <SheetFrame
      title="History"
      backLabel="Profile"
      onBack={onBack}
      // The button that was pressed goes with the change, so the title takes focus again.
      focusKey={`history:${entries.find(({ inUse }) => inUse)?.revision ?? "none"}`}
    >
      {entries.length === 0 ? <p className={shared.text}>There is no version yet.</p> : null}
      <ol className={shared.list} aria-label="Versions, newest first">
        {entries.map((entry, index) => (
          <Entry
            key={entry.revision}
            entry={entry}
            first={index === entries.length - 1}
            onGoBack={() => onGoBack(entry.revision, versionName(entry))}
          />
        ))}
      </ol>
    </SheetFrame>
  );
}
