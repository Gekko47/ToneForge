import type { Change } from "../core/domain/Change";

/** The longest stretch that can be a single stated value rather than a passage. */
const VALUE_LENGTH_CAP = 60;

/**
 * Whether the number in this change is one the author decided to replace.
 *
 * The apply-time preservation check refuses any write that drops a figure, which
 * is right for a rewrite and wrong for the one write whose whole purpose is to
 * change a figure. The exemption is deliberately narrow: the author's own,
 * approved, character-ranged replacement of one short value, guarded by its exact
 * original text. It excuses digits only; a dropped link or acronym still refuses.
 */
export function mayReplaceNumber(change: Change, literal: string): boolean {
  const precondition = change.precondition;
  return (
    change.replacesValue === true &&
    change.source === "user" &&
    change.approvalState === "approved" &&
    change.type === "replaceText" &&
    change.range.unit === "character" &&
    precondition?.kind === "text" &&
    precondition.expectedText.length <= VALUE_LENGTH_CAP &&
    !/[\r\n]/.test(precondition.expectedText) &&
    /^\d/.test(literal)
  );
}
