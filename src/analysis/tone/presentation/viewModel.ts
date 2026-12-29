/** Plain-language view of a tone report (Batch 41 / W4.9, §5.6). */
import { TONE_ISSUES_SHOWN_DEFAULT } from "../constants";
import type { ToneIssue, ToneSeverity } from "../contracts/issue";
import type { ToneReport } from "../contracts/report";

export interface ToneViewIssue {
  readonly issue: ToneIssue;
  readonly section: string;
  readonly expanded: boolean;
}

export type ToneSectionStatus = "Matches" | "Differs" | "Not enough text";

export interface ToneViewSection {
  readonly id: string;
  readonly heading: string;
  readonly purpose: string;
  readonly tone: string;
  readonly status: ToneSectionStatus;
}

export interface ToneView {
  readonly overview: {
    readonly expected: string;
    readonly observed: string;
    readonly counts: Readonly<Record<ToneSeverity, number>>;
  };
  readonly priorities: readonly ToneViewIssue[];
  readonly minor: readonly ToneViewIssue[];
  readonly sections: readonly ToneViewSection[];
}

const ORDER: Readonly<Record<ToneSeverity, number>> = {
  high: 0,
  medium: 1,
  low: 2,
  informational: 3,
};

export function sectionLabelOf(heading: string): string {
  return heading.trim() || "Opening text";
}

function expectedLine(report: ToneReport): string {
  const source =
    report.baseline.origin === "preset"
      ? "The chosen tone"
      : Object.keys(report.baseline.perDimension).length > 0
        ? "Your profile and the rest of the document"
        : "The rest of the document";
  if (report.expectedTone.length === 0) return `${source}: no single tone stands out.`;
  return `${source}: ${report.expectedTone.join(", ")}.`;
}

/** A difference the section's purpose explains is counted and said, not listed. */
const isUsual = ({ classification }: ToneIssue): boolean =>
  classification === "intentional_or_expected";

const usualLine = (count: number): string =>
  count === 1
    ? "1 difference is usual for its kind of section and is not listed."
    : `${count} differences are usual for their kind of section and are not listed.`;

export function buildToneView(report: ToneReport): ToneView {
  const headings = new Map(
    report.sections.map((section) => [section.id, sectionLabelOf(section.heading)]),
  );
  const position = (issue: ToneIssue): number => issue.evidence[0]?.documentStart ?? 0;
  const ordered = [...report.issues].sort(
    (left, right) =>
      ORDER[left.severity] - ORDER[right.severity] || position(left) - position(right),
  );
  const view = (issue: ToneIssue, expanded: boolean): ToneViewIssue => ({
    issue,
    section: headings.get(issue.observed.sectionId) ?? sectionLabelOf(""),
    expanded,
  });
  const others = ordered.filter((issue) => !isUsual(issue));
  // With nothing else to list, the pane would say no differences were found, so they stay.
  const listed = others.length > 0 ? others : ordered;
  const unlisted = ordered.length - listed.length;
  const main = listed.filter((issue) => ORDER[issue.severity] <= ORDER.medium);
  const differing = new Set(others.map((issue) => issue.observed.sectionId));
  const observed =
    report.observedTone.length === 0
      ? "The document has no single overall tone."
      : `Overall the document reads as ${report.observedTone.join(", ")}.`;
  return {
    overview: {
      expected: expectedLine(report),
      observed: unlisted === 0 ? observed : `${observed} ${usualLine(unlisted)}`,
      counts: report.summary.bySeverity,
    },
    priorities: main.map((issue, index) => view(issue, index < TONE_ISSUES_SHOWN_DEFAULT)),
    minor: listed
      .filter((issue) => ORDER[issue.severity] > ORDER.medium)
      .map((issue) => view(issue, false)),
    sections: report.sections.map((section) => ({
      id: section.id,
      heading: sectionLabelOf(section.heading),
      purpose: section.function.replace(/_/g, " "),
      tone: section.observedTone.join(", "),
      status:
        differing.has(section.id) || section.differsIn.length > 0
          ? "Differs"
          : section.assessed
            ? "Matches"
            : "Not enough text",
    })),
  };
}
