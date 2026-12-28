/** The list-level sheets: what was checked, explained differences, document style. */
import React from "react";
import { SheetFrame } from "./ReviewSheet";
import CoverageNotice, { type CoverageCounts } from "./CoverageNotice";
import { AssumptionList, QuestionList, type ArgumentListsProps } from "./ArgumentLists";
import EarlierReport, { type EarlierReportProps } from "./EarlierReport";
import ExplainedDifferences, { type ExplainedEntry } from "./ExplainedDifferences";
import RequirementList, { type RequirementListProps } from "./RequirementList";
import SectionPurposes, { type SectionPurposesProps } from "./SectionPurposes";
import { NoteCheckSwitch } from "../../components/NoteCheckSwitch";
import StyleDocumentSummary, { type StyleDocumentSummaryProps } from "./StyleDocumentSummary";
import ToneOverview, { type ToneOverviewProps } from "./ToneOverview";
import { useSheetStyles } from "./sheetStyles";

export type ListSheetKind =
  | "checked"
  | "minor"
  | "explained"
  | "style"
  | "questions"
  | "assumptions"
  | "requirements"
  | "sections"
  | "earlier";

export const LIST_SHEET_TITLES: Readonly<Record<ListSheetKind, string>> = {
  checked: "What was checked",
  minor: "Minor differences",
  explained: "Checked and explained",
  style: "Document style",
  questions: "Questions and answers",
  assumptions: "Assumptions",
  requirements: "Report requirements",
  sections: "What each section is for",
  earlier: "Compare with an earlier report",
};

export interface CheckedCoverage {
  label: string;
  examined: number;
  /** Left out where the whole is not known, so nothing claims it was all examined. */
  total?: number | undefined;
  counts?: CoverageCounts | undefined;
  notes?: readonly string[] | undefined;
  /** Offer the switch that lets footnotes be read, beside the line that says they were not. */
  noteSwitch?: boolean | undefined;
}

export interface CheckedFacts {
  /** "Last scan", "Profile", "AI provider" and the like. */
  facts: readonly { label: string; value: string }[];
  coverage: readonly CheckedCoverage[];
  toneView?: ToneOverviewProps["view"] | null | undefined;
}

function WhatWasChecked({
  facts,
  coverage,
  toneView,
  onCheckNotes,
}: CheckedFacts & Pick<ReportSheets, "onCheckNotes">): React.ReactNode {
  const styles = useSheetStyles();
  return (
    <div className={styles.stack}>
      {facts.map((fact) => (
        <p key={fact.label} className={styles.note}>
          {`${fact.label}: ${fact.value}`}
        </p>
      ))}
      {coverage.map((entry) => (
        <div key={entry.label} className={styles.tight}>
          <CoverageNotice
            ariaLabel={entry.label}
            examined={entry.examined}
            total={entry.total}
            counts={entry.counts}
          />
          {(entry.notes ?? []).map((note) => (
            <p key={note} className={styles.note}>
              {note}
            </p>
          ))}
          {entry.noteSwitch === true ? (
            <NoteCheckSwitch checked={false} onChange={onCheckNotes} />
          ) : null}
        </div>
      ))}
      {toneView === null || toneView === undefined ? null : <ToneOverview view={toneView} />}
    </div>
  );
}

/** The sheets about the report as a whole. */
export interface ReportSheets {
  argument: ArgumentListsProps;
  requirements: RequirementListProps;
  earlier: EarlierReportProps;
  sections: SectionPurposesProps;
  onCheckNotes: (checked: boolean) => void;
}

export interface ListSheetProps {
  kind: ListSheetKind;
  onBack: () => void;
  checked: CheckedFacts;
  explained: readonly ExplainedEntry[];
  documentStyle: StyleDocumentSummaryProps;
  report: ReportSheets;
  /** Why the last "Go to" on this sheet did not work. */
  refusal: string | null;
  /** The minor findings, rendered by the page with the same rows as the list. */
  minor: React.ReactNode;
}

export default function ListSheet({
  kind,
  onBack,
  checked,
  explained,
  documentStyle,
  report,
  refusal,
  minor,
}: ListSheetProps): React.ReactNode {
  const styles = useSheetStyles();
  return (
    <SheetFrame title={LIST_SHEET_TITLES[kind]} backLabel="Back" onBack={onBack} focusKey={kind}>
      {refusal === null ? null : (
        <p role="alert" className={styles.note}>
          {refusal}
        </p>
      )}
      {kind === "checked" ? (
        <WhatWasChecked {...checked} onCheckNotes={report.onCheckNotes} />
      ) : null}
      {kind === "explained" ? <ExplainedDifferences entries={explained} /> : null}
      {kind === "style" ? <StyleDocumentSummary {...documentStyle} /> : null}
      {kind === "questions" ? <QuestionList {...report.argument} /> : null}
      {kind === "assumptions" ? <AssumptionList {...report.argument} /> : null}
      {kind === "requirements" ? <RequirementList {...report.requirements} /> : null}
      {kind === "sections" ? <SectionPurposes {...report.sections} /> : null}
      {kind === "earlier" ? <EarlierReport {...report.earlier} /> : null}
      {kind === "minor" ? minor : null}
    </SheetFrame>
  );
}
