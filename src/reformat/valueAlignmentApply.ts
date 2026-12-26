/**
 * Write one aligned value as a tracked change (Batch 51). Exactly one change,
 * with the original value as its precondition, through the shared reviewed
 * apply path. The place is found again in the live document.
 */
import { v4 as uuidv4 } from "uuid";
import { ChangeSchema, type Change } from "../core/domain/Change";
import { createChangePlan } from "../core/domain/ChangePlan";
import type { DocumentNode } from "../core/domain/DocumentSnapshot";
import type { GovernanceProfile } from "../core/domain/GovernanceProfile";
import { isProtectedNode, quotationsByNode } from "../rules/protection";
import { keepsQuotations, protectsQuotations } from "../rules/quotationGuard";
import { PARTIAL_SELECTION_REFUSAL, supportsRangedReplacement } from "../word/rangeResolution";
import { getStructuredSnapshot } from "../word/documentReader";
import { applyGovernance } from "./applyGovernance";
import { applyReviewedPlan } from "./orchestrator";

export const TABLE_REFUSAL = "This value is in a table. Edit it in Word.";
export const PROTECTED_REFUSAL = "This passage is protected, so it cannot be changed here.";
export const QUOTED_REFUSAL =
  "This value is inside quotation marks, so ToneForge will not change it. Edit it in Word.";
export const MOVED_REFUSAL = "The document changed. Nothing has been written; try again.";

export interface ValueAlignmentWrite {
  /** The sentence that holds the value. */
  readonly quote: string;
  readonly originalText: string;
  readonly replacementText: string;
}

export interface ValueAlignmentApplyResult {
  readonly verified: boolean;
  readonly refusal: string | null;
}

const refuse = (refusal: string): ValueAlignmentApplyResult => ({ verified: false, refusal });

function onlyOnce(haystack: string, needle: string): number | null {
  const first = haystack.indexOf(needle);
  if (needle.length === 0 || first < 0) return null;
  return haystack.indexOf(needle, first + 1) < 0 ? first : null;
}

/** The single node holding the sentence, and the value's offset in the document. */
export function findValueTarget(
  nodes: readonly DocumentNode[],
  write: ValueAlignmentWrite,
  governance?: GovernanceProfile,
): { start: number } | { refusal: string } {
  // Container nodes repeat their children, so only the passages themselves count.
  const holders = nodes.filter(
    (node) =>
      node.type !== "body" && node.type !== "section" && node.text?.includes(write.quote) === true,
  );
  const [node, ...others] = holders;
  if (node === undefined || others.length > 0) return { refusal: MOVED_REFUSAL };
  if (node.type === "table" || node.type === "tableCell") return { refusal: TABLE_REFUSAL };
  if (isProtectedNode(node, [], governance)) {
    return { refusal: PROTECTED_REFUSAL };
  }
  const quoteAt = onlyOnce(node.text ?? "", write.quote);
  const valueAt = onlyOnce(write.quote, write.originalText);
  if (quoteAt === null || valueAt === null || node.sourceRange?.startOffset === undefined) {
    return { refusal: MOVED_REFUSAL };
  }
  const start = quoteAt + valueAt;
  const edit = { start, end: start + write.originalText.length, text: write.replacementText };
  const quotations = quotationsByNode(nodes).get(node);
  if (
    protectsQuotations(governance) &&
    (quotations === undefined || !keepsQuotations(quotations, edit))
  ) {
    return { refusal: QUOTED_REFUSAL };
  }
  return { start: node.sourceRange.startOffset + start };
}

export function buildValueAlignmentChange(
  write: ValueAlignmentWrite,
  target: { start: number },
): Change {
  return ChangeSchema.parse({
    id: uuidv4(),
    type: "replaceText",
    range: {
      start: target.start,
      end: target.start + write.originalText.length,
      unit: "character",
    },
    payload: { text: write.replacementText },
    rationale: "Value aligned with the statement the author kept.",
    precondition: { kind: "text", expectedText: write.originalText },
    approvalRequired: true,
    approvalState: "approved",
    replacesValue: true,
    source: "user",
    reversible: true,
    risk: "medium",
  });
}

export async function applyValueAlignment(
  write: ValueAlignmentWrite,
  /** The policy in force; without it every protected paragraph stays protected. */
  governance?: GovernanceProfile,
): Promise<ValueAlignmentApplyResult> {
  const snapshot = await getStructuredSnapshot();
  const target = findValueTarget(snapshot.nodes, write, governance);
  if ("refusal" in target) return refuse(target.refusal);
  if (!(await supportsRangedReplacement())) return refuse(PARTIAL_SELECTION_REFUSAL);

  const change = buildValueAlignmentChange(write, target);
  const documentId = snapshot.documentId ?? snapshot.contentHash;
  const plan = createChangePlan(snapshot.contentHash, documentId, [change], [], {
    schemaVersion: 2,
    documentId,
    contentHash: snapshot.contentHash,
    structuralHash: snapshot.structuralHash,
    ...(governance === undefined ? {} : { governancePolicyRevision: governance.version }),
  });
  const result = await applyReviewedPlan({
    plan,
    skipRemainingFindingsRefresh: true,
    ...applyGovernance(governance),
  });
  if (result.verified) return { verified: true, refusal: null };
  return refuse(result.verificationError ?? MOVED_REFUSAL);
}
