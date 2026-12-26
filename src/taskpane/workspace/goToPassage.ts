/** "Go to" for a finding's passage, saying so when Word cannot select it. */
import type { ArgumentPlace } from "../../analysis/consistency/contracts/argument";
import { FindingSchema, type Finding } from "../../core/domain/Finding";
import { goToFinding, goToNote, type GoToOutcome } from "../findingNavigation";
import type { ReportOutcome } from "./outcome";

export const CANNOT_SELECT =
  "Word could not select this passage. The text may have changed since the last scan.";

async function travel(
  go: () => Promise<GoToOutcome>,
  key: string,
  report: ReportOutcome | undefined,
  anywhere: boolean,
): Promise<void> {
  report?.(null);
  const { refused } = await go();
  if (!refused) return;
  report?.({ key, refused: true, text: CANNOT_SELECT, ...(anywhere ? { anywhere } : {}) });
}

export async function goToPassage(
  finding: Finding,
  key: string,
  report: ReportOutcome | undefined,
  /** Set when the link outlives its own finding's sheet. */
  anywhere = false,
  /** Go to the note the passage was compared with instead. */
  toNote = false,
): Promise<void> {
  const note = toNote ? finding.deterministic?.compared?.note : undefined;
  const go = () => (note === undefined ? goToFinding(finding) : goToNote(note));
  await travel(go, key, report, anywhere);
}

/** Go to exact words Substance quoted, or to the note it quoted. */
export async function goToQuoted(
  { note, text, start, end }: ArgumentPlace,
  key: string,
  report: ReportOutcome | undefined,
  anywhere = false,
): Promise<void> {
  const go = () =>
    note !== undefined
      ? goToNote(note)
      : goToFinding(
          FindingSchema.parse({
            id: crypto.randomUUID(),
            kind: "consistency",
            category: "consistency.argument",
            range: { start, end, unit: "character" },
            message: text,
            severity: "info",
            evidence: text,
            ruleId: "consistency:argument",
            actionable: false,
            advisoryReason: "Only the author can settle this.",
            nodeIds: [key],
            source: "ai",
            actual: text,
          }),
        );
  await travel(go, key, report, anywhere);
}
