/**
 * Context guards for numeric range candidates in deterministic rules.
 *
 * A hyphen between digits is not always a range: standards part numbers
 * (`BS 8110-2`), telephone subscriber numbers (`0161 496-0000`) and
 * year-prefixed identifiers (`2024-117`) share the shape. The numbers variant
 * scanner and the language number rule share this guard so they agree on what
 * counts as a range. ISO dates are deliberately not matched here; the policy
 * rule's digit-chain guard reports those as uncorrectable rather than hiding
 * them.
 */

const WHITESPACE = "[ \\t\\u00a0\\u202f]";
const DIGIT_CHAR = /\d/u;
const NUMERIC_SEPARATOR = /[.,]/u;
const WHITESPACE_CHAR = /[ \t\u00a0\u202f]/u;

const STANDARD_BODY_PREFIX = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:BS|BSI|EN|ISO|IEC|DIN|ANSI|ASTM|API|IEEE|JIS|NZS|SANS|CSA|GOST|UNI|NF|GB|RFC|AS)(?:${WHITESPACE}+(?:BS|EN|ISO|IEC|DIN|AS|NZS))*${WHITESPACE}*$`,
  "u",
);
const STANDARD_PART_PREFIX = new RegExp(`(?<![\\p{L}\\p{N}])part${WHITESPACE}+$`, "iu");

const PHONE_SUBSCRIBER = /^\d{2,5}[-–—]\d{3,4}$/u;
const PHONE_AREA_BEFORE = new RegExp(
  `(?<![\\p{N}])(?:\\+\\d{1,3}${WHITESPACE}+)?(?:\\(\\d{2,5}\\)|\\d{2,5})${WHITESPACE}+$`,
  "u",
);
const PHONE_CHAIN_AFTER = /^[-–—]\d{3,4}(?!\d)/u;
const PHONE_CHAIN_BEFORE = new RegExp(`\\d{2,5}[-–—]${WHITESPACE}*$`, "u");

const YEAR_PART_IDENTIFIER = /^(\d{4})[-–—](\d{3,})$/u;

interface NumericToken {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

function scanLeftDigits(text: string, index: number): number {
  let cursor = index;
  while (cursor > 0) {
    const char = text[cursor - 1] ?? "";
    if (DIGIT_CHAR.test(char)) {
      cursor -= 1;
      continue;
    }
    if (NUMERIC_SEPARATOR.test(char) && DIGIT_CHAR.test(text[cursor - 2] ?? "")) {
      cursor -= 1;
      continue;
    }
    break;
  }
  return cursor;
}

function scanRightDigits(text: string, index: number): number {
  let cursor = index;
  while (cursor < text.length) {
    const char = text[cursor] ?? "";
    if (DIGIT_CHAR.test(char)) {
      cursor += 1;
      continue;
    }
    if (NUMERIC_SEPARATOR.test(char) && DIGIT_CHAR.test(text[cursor + 1] ?? "")) {
      cursor += 1;
      continue;
    }
    break;
  }
  return cursor;
}

/** The digit expression containing a range match, for either match shape. */
function numericToken(text: string, start: number, end: number): NumericToken {
  let tokenStart = start;
  if (!DIGIT_CHAR.test(text[tokenStart] ?? "")) {
    while (tokenStart > 0 && WHITESPACE_CHAR.test(text[tokenStart - 1] ?? "")) tokenStart -= 1;
  }
  tokenStart = scanLeftDigits(text, tokenStart);
  let tokenEnd = end;
  if (!DIGIT_CHAR.test(text[tokenEnd - 1] ?? "")) {
    while (tokenEnd < text.length && WHITESPACE_CHAR.test(text[tokenEnd] ?? "")) tokenEnd += 1;
  }
  tokenEnd = scanRightDigits(text, tokenEnd);
  return { start: tokenStart, end: tokenEnd, text: text.slice(tokenStart, tokenEnd) };
}

function isYearPartIdentifier(token: string): boolean {
  const match = YEAR_PART_IDENTIFIER.exec(token);
  if (match === null) return false;
  const year = Number(match[1]);
  if (year < 1900 || year > 2099) return false;
  const suffix = match[2] ?? "";
  if (suffix.length !== 4) return true;
  const value = Number(suffix);
  return value < 1900 || value > 2099;
}

/** True when an en dash sits between digits (horizontal spaces allowed). */
export function isNumericRangeDash(text: string, start: number, end: number): boolean {
  let left = start - 1;
  while (left >= 0 && /[ \t\u00a0\u202f]/.test(text[left] ?? "")) left -= 1;
  let right = end;
  while (right < text.length && /[ \t\u00a0\u202f]/.test(text[right] ?? "")) right += 1;
  return /\d/.test(text[left] ?? "") && /\d/.test(text[right] ?? "");
}

/** True when a range-shaped span is a standard, phone or part identifier. */
export function isIdentifierRangeContext(text: string, start: number, end: number): boolean {
  const token = numericToken(text, start, end);
  const before = text.slice(0, token.start);
  const after = text.slice(token.end);
  const compact = token.text.replace(/[ \t\u00a0\u202f]+/gu, "");
  if (STANDARD_BODY_PREFIX.test(before) || STANDARD_PART_PREFIX.test(before)) return true;
  if (
    PHONE_SUBSCRIBER.test(compact) &&
    (PHONE_AREA_BEFORE.test(before) ||
      PHONE_CHAIN_AFTER.test(after) ||
      PHONE_CHAIN_BEFORE.test(before))
  ) {
    return true;
  }
  return isYearPartIdentifier(compact);
}

/**
 * True for "from 26 to 28" and "between 26 to 28". There, "to" belongs to the
 * sentence: "from 26-28" would be a mistake, so no range style applies.
 */
export function isWordedRange(text: string, start: number, found: string): boolean {
  if (found.trim() !== "to") return false;
  return /\b(?:from|between)\s+[£$€]?\d[\d.,]*$/iu.test(text.slice(0, start));
}
