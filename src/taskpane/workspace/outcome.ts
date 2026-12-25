/** What a decision did, shown as the one result line and spoken once. */
export interface Outcome {
  /** The item the decision was about. */
  readonly key: string;
  readonly text: string;
  /** A refused change keeps the sheet where it is. */
  readonly refused?: boolean | undefined;
  /** Offered for status changes only; document changes are undone in Word. */
  readonly undo?: boolean | undefined;
  /** The document changed, so the reviews of it need looking at again. */
  readonly wrote?: boolean | undefined;
  readonly view?: (() => void) | undefined;
}

export type ReportOutcome = (outcome: Outcome) => void;

export const SKIPPED = "Skipped.";
export const DISMISSED = "Dismissed for this session.";
export const REPLACED = "Replacement applied, tracked in Word.";

export function messageOf(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message.trim().length > 0 ? cause.message : fallback;
}
