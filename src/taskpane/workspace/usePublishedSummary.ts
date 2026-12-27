/** Counts the list shows, published for the pane header and Home. */
import { NOT_IN_WORD } from "../../shared/office/officeHelpers";
import { useEffect, useRef } from "react";
import type { ReviewItem } from "./reviewItem";
import { isResolvedStatus, type ItemStatus } from "./statuses";
import type { WorkspaceSummary } from "./useWorkspaceShellState";

export interface OpenCounts {
  all: number;
  style: number;
  tone: number;
  substance: number;
}

export function openCountsOf(
  items: readonly ReviewItem[],
  statuses: Readonly<Record<string, ItemStatus>>,
): OpenCounts {
  const counts = { all: 0, style: 0, tone: 0, substance: 0 };
  items.forEach((item) => {
    if (isResolvedStatus(statuses[item.key] ?? "open")) return;
    counts.all += 1;
    counts[item.engine] += 1;
  });
  return counts;
}

/** The later of two ISO timestamps, either of which may be missing. */
export function latest(first: string | undefined, second: string | undefined): string | null {
  const times = [first, second].filter((value): value is string => value !== undefined);
  return times.sort().pop() ?? null;
}

export interface SummaryInput {
  openCounts: OpenCounts;
  scanning: boolean;
  running: boolean;
  stale: boolean;
  /** The scan's error message, or null while there is none. */
  styleError: string | null;
  finishedAt: string | null;
  sheetOpen: boolean;
}

export function usePublishedSummary(
  input: SummaryInput,
  onSummary: ((summary: WorkspaceSummary) => void) | undefined,
): void {
  const { openCounts, styleError } = input;
  const summary: WorkspaceSummary = {
    open: openCounts.all,
    openByLens: {
      style: openCounts.style,
      tone: openCounts.tone,
      substance: openCounts.substance,
    },
    scanning: input.scanning,
    running: input.running,
    stale: input.stale,
    error:
      styleError === null
        ? "none"
        : styleError === NOT_IN_WORD || styleError.includes("Office")
          ? "host"
          : "scan",
    finishedAt: input.finishedAt,
    sheetOpen: input.sheetOpen,
  };
  const published = JSON.stringify(summary);
  const listener = useRef(onSummary);
  listener.current = onSummary;
  useEffect(() => {
    listener.current?.(JSON.parse(published) as WorkspaceSummary);
  }, [published]);
}
