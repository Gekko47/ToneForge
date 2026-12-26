/** "Go to" for a finding's passage, saying so when Word cannot select it. */
import type { Finding } from "../../core/domain/Finding";
import { goToFinding } from "../findingNavigation";
import type { ReportOutcome } from "./outcome";

export const CANNOT_SELECT =
  "Word could not select this passage. The text may have changed since the last scan.";

export async function goToPassage(
  finding: Finding,
  key: string,
  report: ReportOutcome | undefined,
  /** Set when the link outlives its own finding's sheet. */
  anywhere = false,
): Promise<void> {
  report?.(null);
  const { refused } = await goToFinding(finding);
  if (!refused) return;
  report?.({ key, refused: true, text: CANNOT_SELECT, ...(anywhere ? { anywhere } : {}) });
}
