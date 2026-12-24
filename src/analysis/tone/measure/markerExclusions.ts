/**
 * Contextual exclusions for single-word marker hits (Batch 35 review).
 *
 * The lexicons are closed word lists matched lower-cased, so a few surfaces
 * need their neighbours or their original casing to avoid a false hit. Every
 * check is constant time and uses only the token stream.
 */
import { ROMAN_NUMERAL_LABELS } from "./markerWords";
import type { WordToken } from "./tokenise";

const ROMAN_NUMERAL_LABEL_SET: ReadonlySet<string> = new Set(ROMAN_NUMERAL_LABELS);
const DATE_NUMBER = /^(?:\d{1,2}(?:st|nd|rd|th)?|\d{4})$/;

function sameSentence(token: WordToken, other: WordToken | undefined): other is WordToken {
  return other !== undefined && other.sentenceIndex === token.sentenceIndex;
}

/** `critical path` and `critical paths` are scheduling terms, not evaluations. */
function isCriticalPath(tokens: readonly WordToken[], index: number, token: WordToken): boolean {
  const next = tokens[index + 1];
  return sameSentence(token, next) && (next.lower === "path" || next.lower === "paths");
}

/** `I` after a Roman-numeral label such as `Part I` is not a pronoun. */
function isRomanNumeralI(tokens: readonly WordToken[], index: number, token: WordToken): boolean {
  const previous = tokens[index - 1];
  return sameSentence(token, previous) && ROMAN_NUMERAL_LABEL_SET.has(previous.lower);
}

/**
 * The month rather than the modal: capitalised `May` mid-sentence, or next to a
 * day or year number when it opens the sentence.
 */
function isMonthMay(tokens: readonly WordToken[], index: number, token: WordToken): boolean {
  if (token.text !== "May") return false;
  const previous = tokens[index - 1];
  if (sameSentence(token, previous)) return true;
  const next = tokens[index + 1];
  return sameSentence(token, next) && DATE_NUMBER.test(next.lower);
}

/** True when the word hit at `index` must not count towards `classId`. */
export function isExcludedHit(
  tokens: readonly WordToken[],
  index: number,
  classId: string,
): boolean {
  const token = tokens[index];
  if (token === undefined) return false;
  switch (classId) {
    case "evaluative":
      return token.lower === "critical" && isCriticalPath(tokens, index, token);
    case "firstPersonSingular":
      return token.lower === "i" && isRomanNumeralI(tokens, index, token);
    case "firstPersonPlural":
      return token.text === "US";
    case "modalWeak":
      return isMonthMay(tokens, index, token);
    default:
      return false;
  }
}
