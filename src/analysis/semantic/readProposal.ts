/** Reads the model's proposed revision as a replacement for the selected text. */
import { normalizeLineEndings, stripParagraphMark } from "../../shared/utils/text";
import type { ProposedRevision } from "./reviewSchema";

/**
 * The proposal, or null when it was written against different text.
 *
 * The selection is sent as a JSON string, and models copy its quotation marks and
 * escapes into the answer. That is the same text still encoded, so it is decoded
 * once, and then has to match exactly like any other.
 */
export function readProposal(
  proposal: ProposedRevision,
  selectedText: string,
): ProposedRevision | null {
  if (sameSpan(proposal.original, selectedText)) return proposal;
  const original = decoded(proposal.original);
  if (original === null || !sameSpan(original, selectedText)) return null;
  const revised = decoded(proposal.revised) ?? proposal.revised;
  return revised.trim() === "" ? null : { original, revised };
}

/** The text a JSON string encodes, or null when this is not one. */
function decoded(text: string): string | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

/**
 * Whether two texts name the same span.
 *
 * Line endings are unified and one trailing paragraph mark is dropped, so a
 * faithful copy is not refused because Word returned `\r` and JSON carried `\n`.
 * Every other space is part of the span.
 */
function sameSpan(original: string, selected: string): boolean {
  return (
    stripParagraphMark(normalizeLineEndings(original)) ===
    stripParagraphMark(normalizeLineEndings(selected))
  );
}
