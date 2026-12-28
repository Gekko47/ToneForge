/** A short form and its own number, written together or apart ("EOT2" / "EOT 2"). */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import { excludedFromConsistency } from "../protection";

export const ABBREVIATION_NUMBER_PREFIX = "abbreviation:number:";
export const NUMBER_APART = "number-apart";
export const NUMBER_JOINED = "number-joined";

const NUMBERED =
  /(?<![\p{L}\p{N}/.\-–_])(\p{Lu}{2,6})([ \u00a0]?)(\d{1,3})(?![\p{L}\p{N}/\-–_]|[.,]\d)/gu;
const ALONE = /(?<![\p{L}\p{N}/&.\-–_])\p{Lu}{2,6}(?![ \u00a0]\d)(?=s?(?:[\s.,;:)]|$))/gu;

/**
 * Only a short form the document also uses by itself, as "the EOT" is, is compared. "IR06"
 * and "JS1" are references, and changing one would send the reader to nothing.
 */
export function scanAbbreviationNumbers(
  nodes: readonly DocumentNode[],
  emit: (nodeIndex: number, groupKey: string, formId: string, start: number, end: number) => void,
): void {
  const read = nodes.map((node) => (excludedFromConsistency(node) ? "" : (node.text ?? "")));
  const words = new Set(read.flatMap((text) => text.match(ALONE) ?? []));
  read.forEach((text, nodeIndex) => {
    for (const match of text.matchAll(NUMBERED)) {
      const [whole, short = "", gap] = match;
      if (!words.has(short)) continue;
      const form = gap === "" ? NUMBER_JOINED : NUMBER_APART;
      const key = `${ABBREVIATION_NUMBER_PREFIX}${short}`;
      emit(nodeIndex, key, form, match.index, match.index + whole.length);
    }
  });
}

export function renderAbbreviationNumber(
  text: string,
  groupKey: string,
  targetFormId: string,
): string | null {
  if (!groupKey.startsWith(ABBREVIATION_NUMBER_PREFIX)) return null;
  const [, short, digits] = /^(\p{Lu}+)\s?(\d+)$/u.exec(text) ?? [];
  if (short === undefined || digits === undefined) return null;
  return targetFormId === NUMBER_JOINED ? `${short}${digits}` : `${short} ${digits}`;
}

export function abbreviationNumberLabel(groupKey: string): string | null {
  if (!groupKey.startsWith(ABBREVIATION_NUMBER_PREFIX)) return null;
  return `${groupKey.slice(ABBREVIATION_NUMBER_PREFIX.length)} with its number`;
}
