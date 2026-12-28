/**
 * An earlier report, held only while the pane is open (SB-22).
 *
 * The text lives in this hook and nowhere else: it is not saved, logged or put in the review
 * log, and only the opinions that `useViewsAsked` is told to Send are sent. Removing the file, choosing another or closing the pane drops it.
 */
import { useEffect, useRef, useState } from "react";
import {
  compareReports,
  type EarlierComparison,
  type ReportChange,
} from "../../analysis/earlier/compareReports";
import { readDocx, type EarlierParagraph, type ReadFailure } from "../../analysis/earlier/readDocx";
import type { DocumentStructure } from "../../analysis/structure";
import type { ChangeRow, EarlierReportProps } from "./components/EarlierReport";
import { usePaneVisibility } from "../state/usePaneVisibility";
import { goToPassage } from "./goToPassage";
import { placeFinding } from "./placeFinding";
import type { ReportOutcome } from "./outcome";
import { useViewsAsked } from "./useViewsAsked";

const FAILURES: Readonly<Record<ReadFailure, string>> = {
  notWord: "This file could not be read. Choose a Word document (.docx).",
  locked: "This file has a password or is in an older format. Save a copy as .docx without one.",
  tooLarge: "This file is too large to compare.",
  empty: "No text was found in this file.",
};

function titleOf({ kind, was = "", is = "" }: ReportChange): string {
  switch (kind) {
    case "figure":
    case "date":
      return `${was}, now ${is}`;
    case "conclusion":
      return "This conclusion seems to have changed";
    case "firmness":
      return "This opinion is held more, or less, firmly";
    case "removed":
      return "This opinion was not found in this report";
    case "view":
      return "This opinion seems to have changed";
  }
}

const counted = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

function notesOf(
  { read, same, reworded, missing }: EarlierComparison,
  open: number,
  explained: number,
  asked: boolean,
): string[] {
  return [
    open === 0
      ? "No change left to explain was found."
      : `${counted(open, "change", "changes")} to explain.`,
    ...(explained > 0 ? [`${explained} marked by you as explained.`] : []),
    `${same} of ${counted(read, "sentence is", "sentences are")} the same in both.`,
    ...(reworded > 0 && !asked
      ? [`${counted(reworded, "opinion is", "opinions are")} worded differently. Read them again.`]
      : []),
    ...(missing > 0
      ? [
          `${counted(missing, "other sentence was", "other sentences were")} not found in this report.`,
        ]
      : []),
  ];
}

export function useEarlierReport(
  structure: DocumentStructure | null,
  /** Whether its sheet is on screen. */
  open: boolean,
  onOutcome: ReportOutcome,
  onConnect: () => void,
): EarlierReportProps {
  const [held, setHeld] = useState<{
    name: string;
    paragraphs: readonly EarlierParagraph[];
  } | null>(null);
  const [reading, setReading] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [explained, setExplained] = useState<ReadonlySet<string>>(new Set());
  /* Only the last file picked counts, and none does once the pane has closed. */
  const pick = useRef(0);
  useEffect(
    () => () => {
      pick.current += 1;
    },
    [],
  );
  /* A long report takes most of a second, so an edit is compared when the sheet is next open. */
  const [comparison, setComparison] = useState<EarlierComparison | null>(null);
  useEffect(() => {
    if (held === null) setComparison(null);
    else if (open && structure !== null) {
      setComparison(compareReports(held.paragraphs, structure));
    }
  }, [held, structure, open]);
  const { panel, found } = useViewsAsked(comparison, onConnect);
  const changes = [
    ...(comparison?.changes.filter(({ key }) => found?.settled.has(key) !== true) ?? []),
    ...(found?.changes ?? []),
  ];
  const left = changes.filter(({ key }) => !explained.has(key));

  const drop = (): void => {
    pick.current += 1;
    setHeld(null);
    setFailure(null);
    setReading(false);
    setExplained(new Set());
  };
  usePaneVisibility({ onHidden: drop });
  const read = async (file: File): Promise<void> => {
    drop();
    const own = pick.current;
    setReading(true);
    const result = await file
      .arrayBuffer()
      .then(readDocx)
      .catch(() => ({ failure: "notWord" }) as const);
    if (own !== pick.current) return;
    setReading(false);
    if ("failure" in result) setFailure(FAILURES[result.failure]);
    else setHeld({ name: file.name, paragraphs: result.paragraphs });
  };

  return {
    file: held?.name ?? null,
    reading,
    failure,
    rows: left.map((change): ChangeRow => ({
      key: change.key,
      title: titleOf(change),
      before: change.before,
      now: change.now,
    })),
    notes:
      comparison === null
        ? []
        : notesOf(comparison, left.length, changes.length - left.length, found !== null),
    ask: panel,
    onPick: (file) => void read(file),
    onRemove: drop,
    goTo: (key) => {
      const change = left.find((entry) => entry.key === key);
      if (change?.now === undefined) return;
      const finding = placeFinding("earlier.change", titleOf(change), change.now);
      void goToPassage(finding, key, onOutcome, true);
    },
    onExplained: (key) => setExplained((before) => new Set([...before, key])),
  };
}
