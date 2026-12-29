/**
 * Heading-case mixing for S2 capitalisation consistency (Batch 24 / R:B2.4).
 *
 * Headings are compared per level by their first and later words against a
 * small closed minor-word list. A family whose heading case is set by the
 * profile is left to `language/capitalisation`; the rule body applies that
 * policy gate, not the scanner.
 */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import { tokenizeWords, wordCase, type CapitalisationEmit } from "./capitalisationText";

export const HEADING_GROUP_PREFIX = "capitalisation:heading:level";

const HEADING_LEVEL_PATTERN = /^heading\s*([1-9])$/i;

/** Closed minor-word list for title-vs-sentence heading classification. */
const MINOR_WORDS: ReadonlySet<string> = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "but",
  "by",
  "for",
  "from",
  "in",
  "into",
  "nor",
  "of",
  "on",
  "onto",
  "or",
  "over",
  "per",
  "so",
  "the",
  "to",
  "up",
  "via",
  "with",
  "without",
]);

export interface FormattingParagraphView {
  readonly nodeId?: string | undefined;
  readonly styleName?: string | undefined;
}

function headingLevel(
  node: DocumentNode,
  paragraphsById: ReadonlyMap<string, FormattingParagraphView>,
): number {
  const styleName = paragraphsById.get(node.nodeId)?.styleName?.trim() ?? "";
  const match = HEADING_LEVEL_PATTERN.exec(styleName);
  return match === null ? 1 : Number.parseInt(match[1] ?? "1", 10);
}

/** Title or sentence case for one heading, or null when unclassifiable. */
export function classifyHeading(text: string): "title" | "sentence" | null {
  const tokens = tokenizeWords(text);
  if (tokens.length < 2) return null;
  const forms = tokens.map((token) => wordCase(token.text));
  if (forms[0] !== "title") return null;
  // "Appendix B — Costs": the letter and the word after a dash or colon show no case.
  const rest = tokens.slice(1).flatMap((token, index) => {
    const gap = text.slice(tokens[index]?.end ?? 0, token.start);
    if (/[:\u2013\u2014]|\s-\s/u.test(gap) || /^\p{Lu}$/u.test(token.text)) return [];
    return [{ token, form: forms[index + 1] ?? "mixed" }];
  });
  if (rest.length === 0) return null;
  const titleLike = rest.every(({ token, form }) => {
    if (form === "title") return true;
    return form === "lower" && MINOR_WORDS.has(token.text.toLowerCase());
  });
  const hasLaterContentTitle = rest.some(
    ({ token, form }) => form === "title" && !MINOR_WORDS.has(token.text.toLowerCase()),
  );
  if (titleLike && hasLaterContentTitle) return "title";
  const sentenceLike = rest.every(({ form }) => form === "lower");
  return sentenceLike ? "sentence" : null;
}

/** Emit one heading occurrence per classified heading, grouped by level. */
export function emitHeadingGroups(
  nodes: readonly DocumentNode[],
  paragraphs: readonly FormattingParagraphView[],
  emit: CapitalisationEmit,
): void {
  const paragraphsById = new Map<string, FormattingParagraphView>();
  paragraphs.forEach((paragraph) => {
    if (paragraph.nodeId !== undefined && !paragraphsById.has(paragraph.nodeId)) {
      paragraphsById.set(paragraph.nodeId, paragraph);
    }
  });
  nodes.forEach((node, nodeIndex) => {
    if (node.type !== "heading" || node.includedInGovernance === false) return;
    const text = node.text ?? "";
    if (text.trim().length === 0) return;
    const form = classifyHeading(text);
    if (form === null) return;
    emit(
      nodeIndex,
      `${HEADING_GROUP_PREFIX}${headingLevel(node, paragraphsById)}`,
      form,
      0,
      text.length,
    );
  });
}
