/** Which statuses each list view shows, and what an empty one says. */
import type { StatusView } from "./components/StatusLine";
import { isResolvedStatus, type ItemStatus } from "./statuses";

export const IN_VIEW: Readonly<Record<StatusView, (status: ItemStatus) => boolean>> = {
  Open: (status) => !isResolvedStatus(status),
  Skipped: (status) => status === "acknowledged" || status === "notAnIssue",
  Fixed: (status) => status === "fixed",
  All: () => true,
};

type Engine = "style" | "tone" | "substance";

export interface EmptyInput {
  view: StatusView;
  /** How many items the view holds. */
  shown: number;
  resolved: number;
  lens: "all" | Engine;
  /** Which engines have read the document; for Tone and Substance, with AI. */
  ran: Readonly<Record<Engine, boolean>>;
  /** True when a run did not read everything. */
  limited: boolean;
}

const NAMES: Readonly<Record<Engine, string>> = {
  style: "Style",
  tone: "Tone",
  substance: "Substance",
};

export function emptyMessage(input: EmptyInput): string | null {
  if (input.shown > 0) return null;
  if (input.view !== "Open") return "Nothing here.";
  if (input.resolved > 0) return `All done here. ${input.resolved} fixed or skipped.`;
  const { lens, ran } = input;
  if (!ran[lens === "all" ? "style" : lens]) return null;
  const missing = lens === "all" ? (["tone", "substance"] as const).filter((id) => !ran[id]) : [];
  if (missing.length === 0 && !input.limited) {
    return lens === "all" ? "No differences found." : `No differences found in ${NAMES[lens]}.`;
  }
  const notRun =
    missing.length === 0 ? "" : ` Not run with AI: ${missing.map((id) => NAMES[id]).join(", ")}.`;
  return `No differences found in what was checked.${notRun}`;
}
