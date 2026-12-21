/**
 * Structural exclusion rules shared by Style, Tone and Substance.
 *
 * The reason vocabulary is closed (ADR-0161): a node type, a closed built-in
 * style name, or empty text. Inline quotations are not block exclusions; they
 * are recorded as node-relative masked ranges and stay eligible so quoted
 * evidence can still be located.
 */

import { detectQuotedRanges } from "../../rules/protection";
import type { ExclusionReason, OffsetRange } from "./types";

const NODE_TYPE_REASONS: Readonly<Record<string, ExclusionReason>> = {
  header: "header",
  footer: "footer",
  footnote: "footnote",
  endnote: "endnote",
  comment: "comment",
  textBox: "textBox",
  shape: "shape",
  smartArt: "smartArt",
  image: "image",
  table: "table",
  tableCell: "tableCell",
  caption: "caption",
  heading: "heading",
};

const CLOSED_STYLE_NAMES: ReadonlySet<string> = new Set([
  "quote",
  "intense quote",
  "block text",
  "code",
  "source code",
  "preformatted",
  "bibliography",
]);

/** The closed style-name exclusion (`style:<name>`), or null when allowed. */
export function styleExclusionReason(styleName: string | undefined): ExclusionReason | null {
  const trimmed = styleName?.trim() ?? "";
  if (trimmed.length === 0) return null;
  const normalized = trimmed.toLowerCase();
  if (CLOSED_STYLE_NAMES.has(normalized) || normalized.startsWith("toc")) {
    return `style:${trimmed}`;
  }
  return null;
}

/**
 * Collect every exclusion reason that applies to one block.
 *
 * Order is deterministic: node type, then closed style name, then empty text.
 * A heading is excluded as prose whether or not its style is also listed.
 */
export function blockExclusionReasons(input: {
  kind: string;
  styleName?: string | undefined;
  text: string;
}): ExclusionReason[] {
  const reasons: ExclusionReason[] = [];
  const typeReason = NODE_TYPE_REASONS[input.kind];
  if (typeReason !== undefined) reasons.push(typeReason);
  const styleReason = styleExclusionReason(input.styleName);
  if (styleReason !== null) reasons.push(styleReason);
  if (input.text.trim().length === 0) reasons.push("empty");
  return reasons;
}

/**
 * Inline quotation spans within one block, node-relative and zero-based.
 *
 * Uses the protection engine's one quote detector so a block mask and a
 * protection finding never disagree about what is a quotation.
 */
export function detectMaskedRanges(text: string): OffsetRange[] {
  const ranges: OffsetRange[] = [];
  for (const finding of detectQuotedRanges(text)) {
    if (finding.startOffset === undefined || finding.endOffset === undefined) continue;
    ranges.push({ start: finding.startOffset, end: finding.endOffset });
  }
  return ranges;
}
