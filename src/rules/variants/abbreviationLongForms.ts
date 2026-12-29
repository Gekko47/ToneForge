/** The long form written again after its short form was given and used ("extension of time" / "EOT"). */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import { excludedFromConsistency, quotationsByNode } from "../protection";
import type { AbbreviationDefinition, AbbreviationEmit } from "./abbreviationDefinitions";

export const ABBREVIATION_LONG_PREFIX = "abbreviation:long:";
export const SHORT_FORM = "short";
export const LONG_FORM = "long";

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
/** Letters said by name with a vowel first, "an EOT", but as a word perhaps not: "a NATO". */
const VOWEL = /^[AEIO]/u;
const EITHER = /^[FHLMNRSUX]/u;
const OPENER =
  /^(?:The|An?|This|That|Each|Any|Every|No|Its|His|Her|Their|Our|My|In|On|Of|For|By|To|As|If|When)$/u;

/**
 * Part of a longer name, "Canadian Environmental Assessment Act", which is not shortened.
 * A word that only opens the sentence does not count.
 */
function inLongerName(text: string, start: number, end: number): boolean {
  if (!/\p{Lu}/u.test(text.slice(start, end).replace(/^an?\s/iu, ""))) return false;
  const before = /(\p{Lu}[\p{L}’'-]*)\s+$/u.exec(text.slice(0, start))?.[1];
  return (
    (before !== undefined && !OPENER.test(before)) || /^\s+\p{Lu}\p{Ll}/u.test(text.slice(end))
  );
}

/**
 * Compared only where the author uses the short form as well, outside quotation marks: a
 * short form nobody uses is another matter. A heading or a caption may name a thing in full.
 */
export function scanLongForms(
  nodes: readonly DocumentNode[],
  definitions: readonly AbbreviationDefinition[],
  emit: AbbreviationEmit,
): void {
  const seen = new Set<string>();
  const quotations = quotationsByNode(nodes);
  const quoted = (nodeIndex: number, at: number): boolean => {
    const node = nodes[nodeIndex];
    const spans = node === undefined ? [] : (quotations.get(node)?.spans ?? []);
    return spans.some(({ start, end }) => at >= start && at < end);
  };
  definitions.forEach((definition) => {
    const { abbreviation, expansion, nodeIndex: definedAt, siteEnd } = definition;
    const key = `${ABBREVIATION_LONG_PREFIX}${abbreviation}`;
    if (seen.has(key)) return;
    seen.add(key);
    // "SRK Model (SRK)": the long form is not a longer way to write the short one.
    if (expansion.split(/\s+/u).includes(abbreviation)) return;
    const words = expansion.split(/\s+/u).map(escape).join("\\s+");
    const long = new RegExp(`(?<![\\p{L}\\p{N}-])(?:an?\\s+)?${words}(?![\\p{L}\\p{N}-])`, "giu");
    const short = new RegExp(
      `(?<![\\p{L}\\p{N}-])${escape(abbreviation)}(?![\\p{L}\\p{N}-])`,
      "gu",
    );
    const sites = definitions.filter((other) => other.expansionKey === definition.expansionKey);
    const found = nodes.flatMap((node, nodeIndex) => {
      if (nodeIndex < definedAt || node.type === "heading" || node.type === "caption") return [];
      if (excludedFromConsistency(node)) return [];
      const hits = (pattern: RegExp, form: string) =>
        [...(node.text ?? "").matchAll(pattern)].map((match) => ({
          nodeIndex,
          form,
          start: match.index,
          end: match.index + match[0].length,
        }));
      return [...hits(long, LONG_FORM), ...hits(short, SHORT_FORM)].filter(
        ({ start, end, form }) =>
          !(form === LONG_FORM && inLongerName(node.text ?? "", start, end)) &&
          (nodeIndex > definedAt || start >= siteEnd) &&
          !sites.some(
            (site) => site.nodeIndex === nodeIndex && start < site.siteEnd && site.siteStart < end,
          ),
      );
    });
    const used = found.filter(({ nodeIndex, start }) => !quoted(nodeIndex, start));
    if (!used.some(({ form }) => form === SHORT_FORM)) return;
    if (new Set(found.map(({ form }) => form)).size < 2) return;
    found.forEach(({ nodeIndex, form, start, end }) => emit(nodeIndex, key, form, start, end));
  });
}

/** Only the long form is changed. The short form may stand for either number, so it is not spelled out. */
export function renderLongForm(text: string, groupKey: string, target: string): string | null {
  if (!groupKey.startsWith(ABBREVIATION_LONG_PREFIX) || target !== SHORT_FORM) return null;
  const short = groupKey.slice(ABBREVIATION_LONG_PREFIX.length);
  const [article] = /^an?(?=\s)/iu.exec(text) ?? [];
  if (article === undefined) return short;
  if (EITHER.test(short)) return null;
  const letter = article.charAt(0);
  return `${VOWEL.test(short) ? `${letter}n` : letter} ${short}`;
}

export const longFormLabel = (groupKey: string): string | null =>
  groupKey.startsWith(ABBREVIATION_LONG_PREFIX)
    ? `“${groupKey.slice(ABBREVIATION_LONG_PREFIX.length)}” and its long form`
    : null;
