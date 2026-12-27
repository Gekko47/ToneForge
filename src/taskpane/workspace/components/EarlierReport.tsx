/** What has changed since an earlier report the author picks (SB-22). */
import React, { useRef } from "react";
import { Button, mergeClasses } from "@fluentui/react-components";
import { useShellAnnouncementOnChange } from "../../shell/announcementContext";
import AskViews, { type AskViewsProps } from "./AskViews";
import { useSheetStyles } from "./sheetStyles";
import { readable } from "../words";

export interface ChangeRow {
  key: string;
  title: string;
  before: { text: string; section: string };
  now: { text: string; section: string } | undefined;
}

export interface EarlierReportProps {
  /** The file being compared, by name. */
  file: string | null;
  reading: boolean;
  failure: string | null;
  rows: readonly ChangeRow[];
  /** What was compared, in plain words. */
  notes: readonly string[];
  /** Offered while some opinions are not settled by their words. */
  ask: AskViewsProps | null;
  onPick: (file: File) => void;
  onRemove: () => void;
  goTo: (key: string) => void;
  onExplained: (key: string) => void;
}

export default function EarlierReport({
  file,
  reading,
  failure,
  rows,
  notes,
  ask,
  onPick,
  onRemove,
  goTo,
  onExplained,
}: EarlierReportProps): React.ReactNode {
  const styles = useSheetStyles();
  const input = useRef<HTMLInputElement>(null);
  useShellAnnouncementOnChange(notes.length === 0 ? null : notes.join(" "));
  const said = (when: string, { text, section }: ChangeRow["before"]): React.ReactNode => (
    <div>
      <p className={styles.note}>{section === "" ? when : `${when}: ${section}`}</p>
      <p className={styles.text}>{readable(text)}</p>
    </div>
  );
  return (
    <div className={mergeClasses(styles.stack, styles.apart)}>
      <div className={styles.tight}>
        <p className={styles.note}>
          {file === null
            ? "Choose your earlier report, or a joint statement. It is read on this computer and never saved."
            : `Compared with ${file}`}
        </p>
        <div className={styles.row}>
          <Button
            appearance={file === null ? "primary" : "secondary"}
            disabled={reading}
            onClick={() => input.current?.click()}
          >
            {reading ? "Reading…" : file === null ? "Choose a Word file" : "Choose another"}
          </Button>
          {file === null ? null : (
            <Button appearance="subtle" onClick={onRemove}>
              Remove
            </Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          hidden
          accept=".docx"
          aria-label="Earlier report"
          onChange={(event) => {
            const [picked] = event.target.files ?? [];
            // So that the same file can be chosen again.
            event.target.value = "";
            if (picked !== undefined) onPick(picked);
          }}
        />
        {failure === null ? null : (
          <p role="alert" className={styles.text}>
            {failure}
          </p>
        )}
        <div>
          {notes.map((note) => (
            <p key={note} className={styles.note}>
              {note}
            </p>
          ))}
        </div>
        {ask === null ? null : <AskViews {...ask} />}
      </div>
      {rows.length === 0 ? null : (
        <ul className={mergeClasses(styles.list, styles.apart)}>
          {rows.map(({ key, title, before, now }) => (
            <li key={key} className={styles.tight}>
              <p className={styles.title}>{title}</p>
              {said("Then", before)}
              {now === undefined ? null : said("Now", now)}
              <p className={styles.note}>Does your report explain this change?</p>
              <div className={styles.row}>
                {now === undefined ? null : (
                  <Button size="small" aria-label={`Go to: ${title}`} onClick={() => goTo(key)}>
                    Go to
                  </Button>
                )}
                <Button
                  size="small"
                  appearance="subtle"
                  aria-label={`It is explained: ${title}`}
                  onClick={() => onExplained(key)}
                >
                  It is explained
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
