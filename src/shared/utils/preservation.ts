/**
 * The figures, dates, links and acronyms a change may not remove.
 *
 * The apply gate refuses any change that drops one. The review reads the same
 * list, so it does not offer a fix the gate would always refuse (ADR-0179).
 */

function preservationLiterals(text: string): string[] {
  const matches =
    text.match(/(?:https?:\/\/\S+|\b\d{4}-\d{2}-\d{2}\b|\b\d+(?:\.\d+)?%?\b|\b[A-Z]{2,}\b)/g) ?? [];
  return Array.from(new Set(matches));
}

/** What `proposed` would lose from `original`. */
export function droppedLiterals(original: string, proposed: string): string[] {
  return preservationLiterals(original).filter((literal) => !proposed.includes(literal));
}

/** Why a fix is not offered when it would lose something. */
export function keptTextReason(dropped: readonly string[]): string {
  const named = dropped.map((literal) => `“${literal}”`).join(", ");
  return `ToneForge never removes a number, link or acronym (${named}). Change this in Word.`;
}
