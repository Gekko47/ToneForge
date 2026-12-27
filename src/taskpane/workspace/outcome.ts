/** What a decision did, shown as the one result line and spoken once. */
export interface Outcome {
  /** The item the decision was about. */
  readonly key: string;
  readonly text: string;
  /** A refused change keeps the sheet where it is. */
  readonly refused?: boolean | undefined;
  /** Offered for status changes only. */
  readonly undo?: boolean | undefined;
  /** Takes back the changes this wrote, all at once, while the document is unchanged. */
  readonly takeBack?: (() => void) | undefined;
  /** The document changed, so the reviews of it need looking at again. */
  readonly wrote?: boolean | undefined;
  readonly view?: (() => void) | undefined;
  /** A refusal shown whichever finding is open, not only beside its own. */
  readonly anywhere?: boolean | undefined;
}

/** `null` takes away a refusal that no longer applies. */
export type ReportOutcome = (outcome: Outcome | null) => void;

export const SKIPPED = "Skipped.";
export const DISMISSED = "Dismissed for this session.";
export const LOG_COPIED: Outcome = { key: "review-log", text: "Review log copied." };
export const LOG_NOT_COPIED: Outcome = {
  key: "review-log",
  refused: true,
  text: "Word did not allow copying, so the review log was not copied.",
};
export const REPLACED = "Replacement applied, tracked in Word.";

export function messageOf(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message.trim().length > 0 ? cause.message : fallback;
}
