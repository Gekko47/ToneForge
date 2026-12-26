/**
 * Protects the words between quotation marks, not the paragraph (ADR-0181, ADR-0182).
 *
 * The review and the apply gate ask the same question of an edit: does every
 * quotation still hold exactly the words it held? An edit whose place in the
 * paragraph cannot be established fails.
 */
import type { Change } from "../core/domain/Change";
import type { DocumentNode } from "../core/domain/DocumentSnapshot";
import type { GovernanceProfile } from "../core/domain/GovernanceProfile";
import { readQuotations, type ParagraphQuotations } from "../shared/utils/quotations";
import { quotationsByNode } from "./protection";

interface Span {
  readonly start: number;
  readonly end: number;
}

export interface TextEdit extends Span {
  readonly text: string;
}

const QUOTE_MARK = /^["'\u201c\u201d\u2018\u2019]$/;

/** Changes to the paragraph as a whole, which leave its words alone. */
const PARAGRAPH_ONLY: ReadonlySet<Change["type"]> = new Set([
  "applyStyle",
  "setListLevel",
  "setParagraphFormat",
]);

/** Without a policy, quotations stay protected. */
export function protectsQuotations(policy: GovernanceProfile | undefined): boolean {
  return policy?.protection.protectQuotedText ?? true;
}

/** Whether a span lies wholly between two marks; an insertion point may touch them. */
export function isInsideQuotation(
  { spans }: Pick<ParagraphQuotations, "spans">,
  start: number,
  end: number,
): boolean {
  return spans.some((span) => start >= span.wordsStart && end <= span.wordsEnd);
}

/** Restyling a mark may stop it reading as one, yet no quoted word changes. */
function restylesMark(quotations: ParagraphQuotations, edit: TextEdit): boolean {
  return (
    edit.end - edit.start === 1 &&
    QUOTE_MARK.test(edit.text) &&
    !isInsideQuotation(quotations, edit.start, edit.end) &&
    quotations.spans.some(
      (span) =>
        (edit.start === span.start && edit.end === span.wordsStart) ||
        (edit.start === span.wordsEnd && edit.end === span.end),
    )
  );
}

const wordsOf = (text: string, { spans }: ParagraphQuotations): string[] =>
  spans.map((span) => text.slice(span.wordsStart, span.wordsEnd));

/** Whether each quotation this paragraph is part of still holds its exact words. */
export function keepsQuotations(quotations: ParagraphQuotations, edit: TextEdit): boolean {
  if (quotations.spans.length === 0 || restylesMark(quotations, edit)) return true;
  const { group, at } = quotations;
  const edited = group.map((paragraph, p) =>
    p === at
      ? {
          ...paragraph,
          text: paragraph.text.slice(0, edit.start) + edit.text + paragraph.text.slice(edit.end),
        }
      : paragraph,
  );
  const before = readQuotations(group);
  return readQuotations(edited).every((after, p) => {
    const kept = wordsOf(edited[p]?.text ?? "", after);
    return wordsOf(group[p]?.text ?? "", before[p] ?? after).every((words) => {
      const found = kept.indexOf(words);
      if (found < 0) return false;
      kept.splice(found, 1);
      return true;
    });
  });
}

/** Where a character change falls in the paragraph's own text, or null when unknown. */
function locate(change: Change, node: DocumentNode, text: string): Span | null {
  const { range, precondition } = change;
  const source = node.sourceRange;
  const raw = range.coordinateSpace === "raw";
  const nodeStart = raw ? source?.rawStartOffset : source?.startOffset;
  const nodeEnd = raw ? source?.rawEndOffset : source?.endOffset;
  const expected = precondition?.kind === "text" ? precondition.expectedText : undefined;
  // Raw offsets also count tracked deletions, which this text leaves out.
  const comparable = !raw || (nodeEnd ?? 0) - (nodeStart ?? 0) === text.length;
  if (nodeStart !== undefined && comparable) {
    const start = range.start - nodeStart;
    const end = range.end - nodeStart;
    const inside = start >= 0 && end <= text.length;
    if (inside && (expected === undefined || text.slice(start, end) === expected)) {
      return { start, end };
    }
  }
  if (expected === undefined || expected.length === 0) return null;
  const first = text.indexOf(expected);
  if (first < 0 || text.indexOf(expected, first + 1) >= 0) return null;
  return { start: first, end: first + expected.length };
}

/** Whether a planned change leaves every quotation in this paragraph as it is. */
export function changeKeepsQuotations(
  change: Change,
  node: DocumentNode,
  /** Every node of the snapshot `node` came from, for a quotation begun elsewhere. */
  nodes: readonly DocumentNode[],
): boolean {
  const text = node.text ?? "";
  const quotations = quotationsByNode(nodes).get(node);
  if (quotations === undefined) return false;
  if (quotations.spans.length === 0 || PARAGRAPH_ONLY.has(change.type)) return true;
  const written = change.type === "deleteRange" ? "" : change.payload["text"];
  if (typeof written !== "string") return false;
  if (change.range.unit === "paragraph") {
    if (change.type === "insertText") return false;
    return keepsQuotations(quotations, { start: 0, end: text.length, text: written });
  }
  if (change.range.unit === "section") return false;
  const place = locate(change, node, text);
  return place !== null && keepsQuotations(quotations, { ...place, text: written });
}
