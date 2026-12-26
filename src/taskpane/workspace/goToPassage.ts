/** "Go to" for a finding's passage, saying so when Word cannot select it. */
import type { Finding } from "../../core/domain/Finding";
import { goToFinding, goToNote } from "../findingNavigation";
import type { ReportOutcome } from "./outcome";

export const CANNOT_SELECT =
  "Word could not select this passage. The text may have changed since the last scan.";

export async function goToPassage(
  finding: Finding,
  key: string,
  report: ReportOutcome | undefined,
  /** Set when the link outlives its own finding's sheet. */
  anywhere = false,
  /** Go to the note the passage was compared with instead. */
  toNote = false,
): Promise<void> {
  report?.(null);
  const note = toNote ? finding.deterministic?.compared?.note : undefined;
  const { refused } = await (note === undefined ? goToFinding(finding) : goToNote(note));
  if (!refused) return;
  report?.({ key, refused: true, text: CANNOT_SELECT, ...(anywhere ? { anywhere } : {}) });
}
