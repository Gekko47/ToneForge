/** What the *What was checked* sheet says, and the first coverage warning. */
import type { ConsistencyReport } from "../../analysis/consistency/contracts/report";
import type { DeterministicReviewReport } from "../../analysis/deterministic/contracts";
import { loadState } from "../../core/state/persistence";
import { selectActiveProfile } from "../../core/state/profileSelectors";
import { providerLabel } from "../settings/settingsModel";
import {
  generalProviderNameFromState,
  isGeneralRoleConfigured,
} from "../settings/providerComposition";
import type { CheckedCoverage, CheckedFacts } from "./components/ListSheets";
import type { LocalToneReport } from "../../analysis/tone/local/localTone";
import type { ToneView } from "../../analysis/tone/presentation/viewModel";
import {
  argumentNotes,
  figureNotes,
  localToneNotes,
  footnoteNotes,
  sourceNotes,
  styleNotes,
  substanceNotes,
  toneNotes,
} from "./coverageNotes";
import type { ToneResult } from "./useWorkspaceShellState";

export interface CheckedInput {
  style: DeterministicReviewReport | null;
  substance: ConsistencyReport | null;
  tone: ToneResult | null;
  localTone?: LocalToneReport | null;
  toneView: ToneView | null;
  finishedAt: string | null;
}

function substanceCoverage(report: ConsistencyReport): CheckedCoverage {
  const { coverage } = report;
  return {
    label: "Substance coverage",
    examined: coverage.statementsConsidered,
    total: coverage.statementsTotal,
    counts: {
      // `unresolved` already counts the comparisons over the limit.
      skipped: coverage.blockOverflowSkipped + coverage.unresolved,
      failed: coverage.decisionParseFailed ? 1 : 0,
    },
    notes: [...argumentNotes(report.argument), ...substanceNotes(coverage)],
  };
}

/** Says which protected paragraphs were read, so "protected" is not taken as "unread". */
function protectedNotes(count: number): string[] {
  if (count === 0) return [];
  const subject = count === 1 ? "1 caption is protected" : `${count} captions are protected`;
  return [`${subject}: compared for consistency only, and never changed.`];
}

export function checkedFacts(input: CheckedInput): CheckedFacts {
  const state = loadState();
  const profile = selectActiveProfile(state, "deterministic");
  const coverage: CheckedCoverage[] = [];
  if (input.style !== null) {
    const style = input.style.coverage;
    coverage.push({
      label: "Style coverage",
      examined: style.examinedScopes.length,
      total: style.requestedScopes.length,
      counts: {
        failed: style.unsupportedScopes.length,
        excluded: style.excludedScopes.length,
        skipped: style.skippedRuleGroups.length,
      },
      notes: [
        ...styleNotes(style),
        ...footnoteNotes(input.style.notes, profile !== null),
        ...sourceNotes(input.style.sources),
        ...protectedNotes(input.style.comparedProtectedParagraphs ?? 0),
      ],
      ...(profile !== null && input.style.notes?.status === "off" ? { noteSwitch: true } : {}),
    });
  }
  if (input.localTone !== null && input.localTone !== undefined) {
    coverage.push({
      label: "Tone: on this computer",
      examined: input.localTone.paragraphs,
      notes: localToneNotes(input.localTone),
    });
  }
  if (input.tone !== null) {
    const tone = input.tone.report.coverage;
    coverage.push({
      label: "Tone coverage",
      examined: tone.segmentsProfiled,
      total: tone.eligibleSegments,
      counts: {
        failed: tone.segmentsFailed + tone.segmentsUnparseable,
        skipped: tone.adjudicationsSkipped + tone.adjudicationsCapped,
      },
      notes: toneNotes(tone),
    });
  }
  const figures = input.style?.figures;
  if (figures !== undefined) {
    coverage.push({
      label: "Substance: dates and sums",
      examined: figures.dates + figures.sums + figures.tableTotals,
      notes: figureNotes(figures),
    });
  }
  if (input.substance !== null) coverage.push(substanceCoverage(input.substance));
  return {
    facts: [
      {
        label: "Last scan",
        value: input.finishedAt === null ? "Not yet" : new Date(input.finishedAt).toLocaleString(),
      },
      {
        label: "Scope",
        value:
          input.style?.notes?.status === "read"
            ? "Body text, with notes compared to it. Headers, footers and comments are left out."
            : "Body text. Headers, footers, notes and comments are left out.",
      },
      {
        label: "Style profile",
        value: profile === null ? "None" : `${profile.name} · r${profile.revision}`,
      },
      {
        label: "AI provider",
        value: isGeneralRoleConfigured(state)
          ? providerLabel(generalProviderNameFromState(state))
          : "None connected",
      },
    ],
    coverage,
    toneView: input.toneView,
  };
}

/** True when Substance ran on a document and took in none of it. */
export function substanceReadNothing(report: ConsistencyReport | null): boolean {
  if (report === null) return false;
  return report.coverage.statementsTotal > 0 && report.coverage.statementsConsidered === 0;
}

/** What was not checked, from the engine's own first note. The full list is under Details. */
const unchecked = (engine: string, notes: readonly string[]): string =>
  notes[0] === undefined ? `${engine} did not check everything.` : `${engine}: ${notes[0]}`;

/** Enough headings to recognise the place; the rest are counted. */
const HEADINGS_NAMED = 2;

function substanceWarning(coverage: ConsistencyReport["coverage"]): string {
  const missed = coverage.limitations.find(({ code }) => code === "section_unread")?.sections ?? [];
  if (missed.length === 0) return unchecked("Substance", substanceNotes(coverage));
  const more = missed.length - HEADINGS_NAMED;
  const names = missed.slice(0, HEADINGS_NAMED).join(", ") + (more > 0 ? ` and ${more} more` : "");
  return `Substance did not read ${names}. Run Substance again to retry.`;
}

/** The first engine that did not read everything, and what it missed. */
export function coverageWarning(input: CheckedInput): string | null {
  if (substanceReadNothing(input.substance)) {
    return "Substance could not read this document. Check the AI provider in Settings, then run it again.";
  }
  const tone = input.tone?.report.coverage;
  if (tone !== undefined && !tone.complete) {
    const share =
      tone.eligibleSegments === 0
        ? 0
        : Math.round((tone.segmentsProfiled / tone.eligibleSegments) * 100);
    return `Tone read ${share}% of the text.`;
  }
  if (input.substance !== null && !input.substance.coverage.complete) {
    return substanceWarning(input.substance.coverage);
  }
  if (input.style !== null && !input.style.coverage.complete) {
    return unchecked("Style", styleNotes(input.style.coverage));
  }
  return null;
}
