/** Which statuses each list view shows, and what an empty one says. */
import type { StatusView } from "./components/StatusLine";
import { isResolvedStatus, type ItemStatus } from "./statuses";

export const IN_VIEW: Readonly<Record<StatusView, (status: ItemStatus) => boolean>> = {
  Open: (status) => !isResolvedStatus(status),
  Skipped: (status) => status === "acknowledged" || status === "notAnIssue",
  Fixed: (status) => status === "fixed",
  All: () => true,
};

export interface EmptyInput {
  view: StatusView;
  /** How many items the view holds. */
  shown: number;
  resolved: number;
  hasRun: boolean;
  /** Null on the *All* tab. */
  lensLabel: string | null;
}

export function emptyMessage(input: EmptyInput): string | null {
  if (input.shown > 0) return null;
  if (input.view !== "Open") return "Nothing here.";
  if (input.resolved > 0) return `All done here. ${input.resolved} fixed or skipped.`;
  if (!input.hasRun) return null;
  return input.lensLabel === null
    ? "No differences found."
    : `No differences found in ${input.lensLabel}.`;
}
