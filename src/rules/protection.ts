/**
 * Protection engine v1 — pure detectors for protected content.
 *
 * Detects quoted text, captions, tracked deletions, comments, text boxes,
 * shapes, alt text, headers/footers, fields, footnotes, and user-locked ranges.
 *
 * Boundary rule: rules/ must stay deterministic — no Office, AI, or UI imports.
 */

import type { DocumentNode } from "../core/domain/DocumentSnapshot";
import type { GovernanceProfile } from "../core/domain/GovernanceProfile";
import { quotationsIn, readQuotations, type ParagraphQuotations } from "../shared/utils/quotations";

export interface ProtectionFinding {
  nodeId: string;
  protectionReason: string;
  nodeType: string;
  /**
   * Node-relative span of an inline quotation, for the quoted-text detector.
   *
   * Optional because node-level detectors name a whole node and have no span.
   * The shared structure module reads these spans as inline masked ranges, so
   * the detector stays the one owner of what counts as a quotation.
   */
  startOffset?: number;
  endOffset?: number;
}

/**
 * The protection reason a paragraph carries, or `undefined` when it is ordinary.
 *
 * Shared by analysis acquisition and `documentReader.getStructuredSnapshot` so
 * the live node graph the apply gate checks classifies captions exactly as the
 * analysis graph does. A quotation protects only its own words, so it is checked
 * against each edit in `quotationGuard.ts` instead (ADR-0181).
 */
export function paragraphProtectionReason(paragraph: {
  styleName?: string | undefined;
}): "caption" | undefined {
  if (/^(?:caption|figure|table)\b/i.test(paragraph.styleName ?? "")) return "caption";
  return undefined;
}

/** Reasons that stop a change to a paragraph but still let consistency be read. */
const READABLE_REASONS: ReadonlySet<string> = new Set(["caption"]);

/**
 * Whether consistency checks must skip this node altogether.
 *
 * A caption is read so its differences can be reported, and the apply gate still
 * refuses any change to it. Every other protection keeps the node unread.
 */
export function excludedFromConsistency(node: {
  includedInGovernance?: boolean | undefined;
  protectionReason?: string | undefined;
}): boolean {
  return node.includedInGovernance === false && !READABLE_REASONS.has(node.protectionReason ?? "");
}

/** Shown wherever a reported difference sits in text ToneForge may not change. */
export const READ_ONLY_TEXT_REASON =
  "This is in a caption or inside quotation marks, so ToneForge will not change it. Edit it in Word.";

/** The quotations in one paragraph read by itself, for text that has no neighbours. */
export function detectQuotedRanges(text: string): ProtectionFinding[] {
  return quotationsIn(text).spans.map(({ start, end }) => ({
    nodeId: "",
    protectionReason: "quoted-text",
    nodeType: "text",
    startOffset: start,
    endOffset: end,
  }));
}

/** The document's running text; a node of any other type is read by itself. */
const FLOWING_TYPES: ReadonlySet<string> = new Set(["paragraph", "listItem", "heading", "caption"]);

const QUOTATIONS = new WeakMap<
  readonly DocumentNode[],
  ReadonlyMap<DocumentNode, ParagraphQuotations>
>();

/**
 * The quotations in every node, read in document order so that one which runs
 * over several paragraphs is found in each of them (ADR-0182).
 */
export function quotationsByNode(
  nodes: readonly DocumentNode[],
): ReadonlyMap<DocumentNode, ParagraphQuotations> {
  const known = QUOTATIONS.get(nodes);
  if (known !== undefined) return known;
  const flowing = nodes.filter((node) => FLOWING_TYPES.has(node.type));
  const read = readQuotations(
    flowing.map(({ text = "", type }) => ({ text, alone: type === "heading" })),
  );
  const byNode = new Map(
    nodes.map((node) => [
      node,
      quotationsIn(FLOWING_TYPES.has(node.type) ? "" : (node.text ?? "")),
    ]),
  );
  flowing.forEach((node, index) => {
    const quotations = read[index];
    if (quotations !== undefined) byNode.set(node, quotations);
  });
  QUOTATIONS.set(nodes, byNode);
  return byNode;
}

/** Detect caption nodes. */
export function detectCaptionNodes(nodes: DocumentNode[]): ProtectionFinding[] {
  return nodes
    .filter((n) => n.type === "caption")
    .map((n) => ({
      nodeId: n.nodeId,
      protectionReason: "caption",
      nodeType: n.type,
    }));
}

/** Detect comment ranges. */
export function detectCommentRanges(nodes: DocumentNode[]): ProtectionFinding[] {
  return nodes
    .filter((n) => n.type === "comment")
    .map((n) => ({
      nodeId: n.nodeId,
      protectionReason: "comment",
      nodeType: n.type,
    }));
}

/** Node types no author may unprotect, whatever the policy says. */
const ALWAYS_PROTECTED_TYPES: readonly string[] = ["smartArt", "contentControl"];

/** Reasons that are always protected, independent of a policy flag. */
const ALWAYS_PROTECTED_REASONS: readonly string[] = ["read-only-scope"];

/**
 * Node types the author controls, each bound to the policy flag that governs it.
 *
 * Every flag exposed by the governance editor appears here or in the reason
 * map below, so turning a flag off actually changes protection.
 */
const POLICY_CONTROLLED_TYPES: Readonly<Record<string, keyof ProtectionPolicyFlags>> = {
  caption: "protectCaptions",
  footnote: "protectFootnotes",
  endnote: "protectFootnotes",
  field: "protectFields",
  header: "protectHeadersFooters",
  footer: "protectHeadersFooters",
  comment: "protectComments",
  textBox: "protectTextBoxes",
  shape: "protectShapes",
  image: "protectAltText",
};

/** Protection reasons the author controls, each bound to a policy flag. */
const POLICY_CONTROLLED_REASONS: Readonly<Record<string, keyof ProtectionPolicyFlags>> = {
  "quoted-text": "protectQuotedText",
  quote: "protectQuotedText",
  caption: "protectCaptions",
  "tracked-deletion": "protectTrackedDeletions",
  trackedDeletion: "protectTrackedDeletions",
  comment: "protectComments",
  textBox: "protectTextBoxes",
  textbox: "protectTextBoxes",
  shape: "protectShapes",
  "alt-text": "protectAltText",
  altText: "protectAltText",
  footnote: "protectFootnotes",
  endnote: "protectFootnotes",
  field: "protectFields",
  header: "protectHeadersFooters",
  footer: "protectHeadersFooters",
};

export interface ProtectionPolicyFlags {
  protectQuotedText: boolean;
  protectCaptions: boolean;
  protectTrackedDeletions: boolean;
  protectComments: boolean;
  protectTextBoxes: boolean;
  protectShapes: boolean;
  protectAltText: boolean;
  protectHeadersFooters: boolean;
  protectFields: boolean;
  protectFootnotes: boolean;
}

/**
 * Check if a node is protected under the given policy.
 *
 * The policy argument is what makes the protection flags mean anything. It was
 * previously accepted and consulted only for `userLockedRanges`, so
 * `protectQuotedText`, `protectCaptions`, and the rest were schema fields that
 * no code path read — a governance author could turn quoted-text protection
 * off and observe nothing at all.
 *
 * Every flag defaults to protecting, and turning one off is the author's
 * explicit choice rather than the absence of one, so a policy that omits a
 * flag is read as the schema default and not as "unprotected".
 */
export function isProtectedNode(
  node: DocumentNode,
  protectedReasons: string[] = [],
  policy?: GovernanceProfile,
): boolean {
  if (!node.editable) return true;
  const reason = node.protectionReason ?? "";
  if (protectedReasons.includes(reason)) return true;
  if (ALWAYS_PROTECTED_REASONS.includes(reason)) return true;
  const protection = policy?.protection;
  if (protection?.userLockedRanges.includes(node.nodeId)) return true;

  const isEnabled = (flag: keyof ProtectionPolicyFlags): boolean =>
    (protection?.[flag] ?? true) === true;

  const reasonFlag = POLICY_CONTROLLED_REASONS[reason];
  if (reasonFlag !== undefined) return isEnabled(reasonFlag);

  const typeFlag = POLICY_CONTROLLED_TYPES[node.type];
  if (typeFlag !== undefined) return isEnabled(typeFlag);
  return ALWAYS_PROTECTED_TYPES.includes(node.type);
}

/** Check if a range is protected under the same policy as an individual node. */
export function isProtectedRange(
  nodeIds: string[],
  nodes: DocumentNode[],
  protectedReasons: string[] = [],
  policy?: GovernanceProfile,
): boolean {
  return nodeIds.some((id) => {
    const node = nodes.find((n) => n.nodeId === id);
    return node ? isProtectedNode(node, protectedReasons, policy) : false;
  });
}
