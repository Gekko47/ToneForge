/**
 * Dotted against undotted writing of the same short form ("e.g." / "eg").
 *
 * A closed list: telling an abbreviation from a word needs to know the pair in
 * advance ("US" is a country, "us" is not). Pure and node-local.
 */
export const ABBREVIATION_DOTS_PREFIX = "abbreviation:dots:";
export const DOTTED_FORM_ID = "dotted";
export const UNDOTTED_FORM_ID = "undotted";

interface DotPair {
  readonly key: string;
  readonly dotted: string;
  readonly undotted: string;
  readonly dottedPattern: RegExp;
  readonly undottedPattern: RegExp;
}

function pair(dotted: string, flags: "gu" | "giu"): DotPair {
  const undotted = dotted.replaceAll(".", "");
  const escaped = dotted.replaceAll(".", "\\.");
  return {
    key: undotted.toLowerCase(),
    dotted,
    undotted,
    dottedPattern: new RegExp(`(?<![\\p{L}\\p{N}.])${escaped}(?![\\p{L}\\p{N}])`, flags),
    // Not part of a longer token, an address or a path.
    undottedPattern: new RegExp(
      `(?<![\\p{L}\\p{N}.@/_-])${undotted}(?![\\p{L}\\p{N}@/_'’-]|\\.\\p{L})`,
      flags,
    ),
  };
}

const PAIRS: readonly DotPair[] = [
  pair("e.g.", "giu"),
  pair("i.e.", "giu"),
  pair("U.K.", "gu"),
  pair("U.S.", "gu"),
  pair("E.U.", "gu"),
  pair("U.N.", "gu"),
];

export function scanAbbreviationDots(
  text: string,
  emit: (groupKey: string, formId: string, start: number, end: number) => void,
): void {
  PAIRS.forEach(({ key, dottedPattern, undottedPattern }) => {
    const groupKey = `${ABBREVIATION_DOTS_PREFIX}${key}`;
    [
      [dottedPattern, DOTTED_FORM_ID] as const,
      [undottedPattern, UNDOTTED_FORM_ID] as const,
    ].forEach(([pattern, formId]) => {
      [...text.matchAll(pattern)].forEach((match) => {
        emit(groupKey, formId, match.index, match.index + match[0].length);
      });
    });
  });
}

/** The same short form written the other way, keeping the first letter's case. */
export function renderAbbreviationDots(
  text: string,
  groupKey: string,
  targetFormId: string,
): string | null {
  const found = PAIRS.find(({ key }) => groupKey === `${ABBREVIATION_DOTS_PREFIX}${key}`);
  if (found === undefined) return null;
  if (targetFormId !== DOTTED_FORM_ID && targetFormId !== UNDOTTED_FORM_ID) return null;
  const target = targetFormId === DOTTED_FORM_ID ? found.dotted : found.undotted;
  return `${text.charAt(0)}${target.slice(1)}`;
}

/** How a group of this kind is named, e.g. "Dots in e.g.". */
export function abbreviationDotsLabel(groupKey: string): string | null {
  const found = PAIRS.find(({ key }) => groupKey === `${ABBREVIATION_DOTS_PREFIX}${key}`);
  return found === undefined ? null : `Dots in ${found.dotted}`;
}
